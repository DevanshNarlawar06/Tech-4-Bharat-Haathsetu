"""Market research by Lyzr agents, and the price suggestion built on it.

definitions.py  who the agents are and what each is told
lyzr.py         the HTTP client
research.py     runs the manager, checks what comes back, stores it
advice.py       turns checked evidence into a price and its reasons

The agents only gather evidence. The price is arithmetic in advice.py, so the
wage floor cannot be argued away by a model, and every number she reads can be
traced to a listing.
"""
