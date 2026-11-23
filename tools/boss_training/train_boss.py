"""Train phase-specific boss policies on a compact, boss-relevant state grid.

This is a reduced version of the supplied training.py:
- AI is the row player (boss); human is the column player.
- AI action sets are restricted per phase.
- Human has all 24 skills.
- Boss/human OP gains are modelled (phase-1 and double-knot +2).
- HP is bucketed to keep the LP count practical for a browser-game build.
"""
from __future__ import annotations

import gzip
import json
import math
import os
import sys
import time
from itertools import product
from multiprocessing import Pool
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE))
import jie_core as core  # noqa: E402
import training_reference as ref  # noqa: E402

SKILLS = core.SKILLS
ATK, OP, DRAIN, NORM, COUNTER = core.ATK, core.OP, core.DRAIN, core.NORM, core.COUNTER
ZERO, HALF = core.ZERO, core.HALF
PT_VALUES = tuple(range(0, 21, 2))
TK_VALUES = (0, 1, 2)
PLAYER_HP = (1, 2, 3, 4, 6, 8, 10, 12)
PLAYER_HP_PHASE3 = tuple(range(1, 13))
AI_HP = {
    # Phase 1/2: the boss believes the player has only 0.5 HP.
    1: (1, 2, 3, 4),
    2: (1, 2, 3, 4),
    # Phase 3: the boss believes its own HP is the sum of the four boxes:
    # 3.0 + 3.0 + 3.0 + 4.5 = 13.5 (27 half-HP units).
    3: (9, 15, 21, 27),
}
PHASE_ACTIONS = {
    1: (1, 2, 9, 11, 14),
    2: (1, 2, 3, 4, 5, 6, 7, 10, 11, 13, 15, 16, 17, 18, 19, 21),
    3: tuple(SKILLS.keys()),
}
TIME_PENALTY = 3e-5
MAX_ITER = 4
NUM_WORKERS = 8
CHUNK_SIZE = 700
OUT = Path(__file__).resolve().parents[2] / "game" / "data" / "jie_boss_pi.json.gz"

_STATES = None
_IDX = None
_PHASE = None
_V = None


def _init_worker(states, idx, values):
    global _STATES, _IDX, _V
    _STATES = states
    _IDX = idx
    _V = values


def pt_bucket(value):
    return max(0, min(20, int(value) // 2 * 2))


def hp_bucket(value, choices):
    return max(1, min(choices[-1], min(choices, key=lambda b: abs(b - value))))


def heuristic(state):
    h0, pt0, tk0, h1, pt1, tk1 = state
    raw = (h0 * 0.5 + pt0 * 0.2 + tk0 * 0.1) - (h1 * 0.5 + pt1 * 0.2 + tk1 * 0.1)
    return math.tanh(raw / 6.0)


def effects(a0, a1, phase):
    """Return damage to AI, damage to human, resource deltas."""
    sid0, n0 = a0
    sid1, n1 = a1
    sk0, sk1 = SKILLS[sid0], SKILLS[sid1]
    dmg0, dmg1, pt_d0, pt_d1, tk_d0, tk_d1 = ref.compute_effects(a0, a1)
    # compute_effects gives every 结 +1; add the extra draw bonus.
    if sk0.stype == OP:
        pt_d0 += (phase - 1) * n0
    if sk1.stype == OP:
        pt_d1 += 2 * n1
    return dmg0, dmg1, pt_d0, pt_d1, tk_d0, tk_d1


def states_for(phase):
    ai_hp = AI_HP[phase]
    player_hp = (1,) if phase < 3 else PLAYER_HP_PHASE3
    return [
        (h0, p0, t0, h1, p1, t1)
        for h0, h1, p0, p1, t0, t1 in product(
            ai_hp, player_hp, PT_VALUES, PT_VALUES, TK_VALUES, TK_VALUES
        )
    ]


def actions_for(phase, player):
    legal = core.legal_actions(player.points, player.tickets) if player else None
    if not player:
        return legal
    return legal


def build_actions(pt, tk, side, phase):
    legal = core.legal_actions(pt, tk)
    if side == 0:
        allowed = set(PHASE_ACTIONS[phase])
        legal = [a for a in legal if a[0] in allowed]
    return legal


def process_chunk(args):
    lo, hi, phase = args
    states = _STATES
    v = _V
    next_v = np.empty(hi - lo, dtype=np.float64)
    entries = []
    max_delta = 0.0
    for pos, idx in enumerate(range(lo, hi)):
        state = states[idx]
        h0, p0, t0, h1, p1, t1 = state
        a_ai = build_actions(p0, t0, 0, phase)
        a_human = core.legal_actions(p1, t1)
        if not a_ai or not a_human:
            next_v[pos] = 0.0
            continue
        matrix = np.empty((len(a_ai), len(a_human)), dtype=np.float64)
        for i, ai_action in enumerate(a_ai):
            for j, human_action in enumerate(a_human):
                d0, d1, dpt0, dpt1, dtk0, dtk1 = effects(ai_action, human_action, phase)
                hp0 = h0 * 0.5 - float(d0)
                hp1 = h1 * 0.5 - float(d1)
                if hp0 <= 0 and hp1 <= 0:
                    # Phase 1/2: the boss imagines the player at 0.5 HP.
                    # If its own hit lands and the player also kills it, the
                    # simulated result is a boss win, not a draw.
                    matrix[i, j] = 1.0 if phase < 3 and d1 >= 0.5 else 0.0
                    continue
                if hp0 <= 0:
                    matrix[i, j] = 1.0 if phase < 3 and d1 >= 0.5 else -1.0
                    continue
                if hp1 <= 0:
                    matrix[i, j] = 1.0
                    continue
                nh0 = hp_bucket(int(round(hp0 * 2)), AI_HP[phase])
                player_choices = (1,) if phase < 3 else PLAYER_HP_PHASE3
                nh1 = hp_bucket(int(round(hp1 * 2)), player_choices)
                np0 = pt_bucket(p0 + dpt0)
                np1 = pt_bucket(p1 + dpt1)
                nt0 = max(0, min(2, t0 + dtk0))
                nt1 = max(0, min(2, t1 + dtk1))
                nxt = (nh0, np0, nt0, nh1, np1, nt1)
                matrix[i, j] = v[_IDX[nxt]] - TIME_PENALTY
        value, prob = ref.solve_matrix_game(matrix)
        next_v[pos] = value
        max_delta = max(max_delta, abs(value - v[idx]))
        entry = [[a_ai[k][0], a_ai[k][1], round(float(prob[k]), 6)] for k in range(len(a_ai)) if prob[k] > 1e-6]
        if entry:
            entries.append((state, entry))
    return lo, max_delta, next_v, entries


def train_phase(phase):
    global _STATES, _IDX, _PHASE, _V
    _PHASE = phase
    _STATES = states_for(phase)
    _IDX = {s: i for i, s in enumerate(_STATES)}
    _V = np.array([heuristic(s) for s in _STATES], dtype=np.float64)
    chunks = [(i, min(i + CHUNK_SIZE, len(_STATES)), phase) for i in range(0, len(_STATES), CHUNK_SIZE)]
    print(f"phase {phase}: {len(_STATES)} states, {len(chunks)} chunks", flush=True)
    start = time.time()
    policy = {}
    for it in range(MAX_ITER):
        next_v = _V.copy()
        new_policy = {}
        max_delta = 0.0
        with Pool(NUM_WORKERS, initializer=_init_worker, initargs=(_STATES, _IDX, _V)) as pool:
            for lo, delta, vals, entries in pool.imap_unordered(process_chunk, chunks):
                next_v[lo:lo + len(vals)] = vals
                max_delta = max(max_delta, delta)
                for state, entry in entries:
                    new_policy[state] = entry
        _V = next_v
        policy = new_policy
        print(f"phase {phase}: iter {it + 1} delta={max_delta:.6f} elapsed={time.time() - start:.1f}s", flush=True)
        if max_delta < 1e-4:
            break
    return policy


def main():
    all_policy = {}
    for phase in (1, 2, 3):
        policy = train_phase(phase)
        for state, entry in policy.items():
            h0, p0, t0, h1, p1, t1 = state
            key = f"p{phase}|{h0},{p0},{t0},{h1},{p1},{t1}"
            all_policy[key] = entry
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT, "wt", encoding="utf-8") as f:
        json.dump(all_policy, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", OUT, "entries", len(all_policy), f"{OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
