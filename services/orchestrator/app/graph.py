"""Xây dựng LangGraph multi-agent theo sơ đồ:

START -> Receptionist -> Analyst -> Searcher -> Validator -> Synthesizer -> Summarizer -> END
              |                         ^            |
              | (chitchat)              +---retry----+
              +-------------------> Synthesizer
"""
from langgraph.graph import END, START, StateGraph

from . import config
from .agents import analyst, receptionist, searcher, summarizer, synthesizer, validator
from .state import AgentState


def route_after_receptionist(state: AgentState) -> str:
    return "synthesizer" if state.get("route") == "chitchat" else "analyst"


def route_after_validator(state: AgentState) -> str:
    if state.get("is_sufficient") or state.get("retry_count", 0) >= config.MAX_SEARCH_RETRIES:
        return "synthesizer"
    return "searcher"  # quay lại tìm kiếm với missing_info


def build_graph():
    g = StateGraph(AgentState)

    g.add_node("receptionist", receptionist)
    g.add_node("analyst", analyst)
    g.add_node("searcher", searcher)
    g.add_node("validator", validator)
    g.add_node("synthesizer", synthesizer)
    g.add_node("summarizer", summarizer)

    g.add_edge(START, "receptionist")
    g.add_conditional_edges("receptionist", route_after_receptionist,
                            {"analyst": "analyst", "synthesizer": "synthesizer"})
    g.add_edge("analyst", "searcher")
    g.add_edge("searcher", "validator")
    g.add_conditional_edges("validator", route_after_validator,
                            {"searcher": "searcher", "synthesizer": "synthesizer"})
    g.add_edge("synthesizer", "summarizer")
    g.add_edge("summarizer", END)

    return g.compile()
