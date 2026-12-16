"""Rank blocked road stretches by how much residential street they cut off.

Main roads count as the way out. A residential street is cut off when every
path from it to a main road crosses a blocked stretch. Each blockage gets the
length of residential street that clearing it alone would reconnect.
"""

from __future__ import annotations

import geopandas as gpd
import networkx as nx
import pandas as pd
from shapely import line_merge, union_all

MAIN_ROADS = {"motorway", "trunk", "primary", "secondary"}
HOME_ROADS = {"residential", "living_street", "unclassified"}
BLOCKING = {"high", "medium"}
SNAP_M = 3.0


def _node(point: tuple[float, float]) -> tuple[float, float]:
    return (round(point[0], 1), round(point[1], 1))


def split_network(roads: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Split road lines at every crossing so each piece runs between two junctions."""
    lines = roads.geometry.explode(index_parts=False)
    noded = gpd.GeoDataFrame(geometry=list(union_all(lines.values).geoms), crs=roads.crs)
    noded = noded[noded.geom_type == "LineString"]

    # union_all drops attributes, so take the road class from the original line under each piece.
    points = gpd.GeoDataFrame(geometry=noded.geometry.interpolate(0.5, normalized=True), crs=roads.crs)
    classes = gpd.sjoin_nearest(points, roads[["fclass", "geometry"]], how="left")
    noded["fclass"] = classes.groupby(level=0)["fclass"].first().str.removesuffix("_link")
    return noded.reset_index(drop=True)


def blocked_edges(edges: gpd.GeoDataFrame, obstructions: gpd.GeoDataFrame) -> pd.Series:
    """Probability of the obstruction lying on each edge, or NaN when the edge is clear."""
    blocking = obstructions[obstructions["probability"].isin(BLOCKING)]
    mids = gpd.GeoDataFrame(geometry=edges.geometry.interpolate(0.5, normalized=True), crs=edges.crs)
    hits = gpd.sjoin_nearest(mids, blocking[["probability", "geometry"]], max_distance=SNAP_M)
    # "high" sorts before "medium", so first() keeps the stronger one.
    return hits.sort_values("probability").groupby(level=0)["probability"].first().reindex(edges.index)


def rank_blockages(
    roads: gpd.GeoDataFrame, obstructions: gpd.GeoDataFrame
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    edges = split_network(roads)
    edges["blocked"] = blocked_edges(edges, obstructions)

    graph = nx.MultiGraph()
    for idx, line in edges.geometry.items():
        a, b = _node(line.coords[0]), _node(line.coords[-1])
        graph.add_edge(a, b, key=idx)
        if edges.at[idx, "fclass"] in MAIN_ROADS and pd.isna(edges.at[idx, "blocked"]):
            graph.add_edge("exit", a, key=-1)

    is_blocked = edges["blocked"].notna()
    open_graph = graph.copy()
    open_graph.remove_edges_from(
        (u, v, k) for u, v, k in graph.edges(keys=True) if k >= 0 and is_blocked[k]
    )

    component = {}
    for i, nodes in enumerate(nx.connected_components(open_graph)):
        component.update(dict.fromkeys(nodes, i))
    reachable = component.get("exit")

    home_m: dict[int, float] = {}
    for idx, line in edges.geometry.items():
        if not is_blocked[idx] and edges.at[idx, "fclass"] in HOME_ROADS:
            comp = component[_node(line.coords[0])]
            home_m[comp] = home_m.get(comp, 0.0) + line.length

    # Touching blocked edges form one blockage: a crew has to clear all of it.
    blocked_graph = nx.Graph()
    for idx in edges.index[is_blocked]:
        line = edges.geometry[idx]
        blocked_graph.add_edge(_node(line.coords[0]), _node(line.coords[-1]), idx=idx)

    rows = []
    for nodes in nx.connected_components(blocked_graph):
        ids = [d["idx"] for _, _, d in blocked_graph.subgraph(nodes).edges(data=True)]
        touched = {component[n] for n in nodes}
        cut_off = sum(home_m.get(c, 0.0) for c in touched if c != reachable) if reachable in touched else 0.0
        rows.append(
            {
                "cut_off_m": round(cut_off),
                "length_m": round(edges.geometry[ids].length.sum()),
                "probability": edges.loc[ids, "blocked"].min(),
                "geometry": line_merge(union_all(edges.geometry[ids].values)),
            }
        )

    columns = ["cut_off_m", "length_m", "probability", "geometry"]
    blockages = gpd.GeoDataFrame(pd.DataFrame(rows, columns=columns), geometry="geometry", crs=edges.crs)
    blockages = blockages.sort_values(["cut_off_m", "length_m"], ascending=[False, True]).reset_index(drop=True)
    blockages["rank"] = blockages.index + 1

    isolated = edges[
        ~is_blocked
        & edges["fclass"].isin(HOME_ROADS)
        & edges.geometry.map(lambda line: component[_node(line.coords[0])] != reachable)
    ]
    return blockages, gpd.GeoDataFrame(geometry=isolated.geometry.values, crs=edges.crs)

