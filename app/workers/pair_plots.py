import base64
import io
import json
import math

import matplotlib
import numpy as np

matplotlib.use('Agg')
import matplotlib.pyplot as plt

KAPPA = 4.74047
MAX_ISOCHRONE_POINTS = 1200


def _to_svg(fig):
    buffer = io.BytesIO()
    fig.savefig(buffer, format='svg', bbox_inches='tight')
    plt.close(fig)
    return base64.b64encode(buffer.getvalue()).decode('ascii')


def _position_plot(payload):
    result = payload['result']
    cluster_distance = float(payload['clusterDistancePc'])
    tidal_radius = payload.get('tidalRadiusPc')
    rank = int(payload.get('rank') or 1)

    fig, ax = plt.subplots(figsize=(8, 8))
    ax.set_aspect('equal')
    ax.set_xlim(-160, 160)
    ax.set_ylim(-160, 160)
    ax.grid(False)

    if tidal_radius is not None and float(tidal_radius) > 0:
        tidal_radius = float(tidal_radius)
        ax.add_patch(plt.Circle(
            (0, 0),
            tidal_radius,
            color='navy',
            fill=False,
            linewidth=1.5,
            linestyle='--',
            label=f'Tidal ({tidal_radius:.1f} pc)'
        ))

    ax.add_patch(plt.Circle(
        (0, 0),
        150,
        color='royalblue',
        fill=False,
        linewidth=1.0,
        linestyle=':',
        alpha=0.6
    ))
    ax.plot(0, 0, 'k+', markersize=10, markeredgewidth=2)

    x_a_pc = float(result['xRefA']) * cluster_distance
    y_a_pc = float(result['yRefA']) * cluster_distance
    x_b_pc = float(result['xRefB']) * cluster_distance
    y_b_pc = float(result['yRefB']) * cluster_distance

    v_a_x_kms = float(result['pmXA']) * (float(result['distAPc']) / 1000.0) * KAPPA
    v_a_y_kms = float(result['pmYA']) * (float(result['distAPc']) / 1000.0) * KAPPA
    v_b_x_kms = float(result['pmXB']) * (float(result['distBPc']) / 1000.0) * KAPPA
    v_b_y_kms = float(result['pmYB']) * (float(result['distBPc']) / 1000.0) * KAPPA

    ax.plot(x_a_pc, y_a_pc, 'o', color='crimson', markersize=8, markeredgecolor='black')
    ax.quiver(
        x_a_pc, y_a_pc, v_a_x_kms, v_a_y_kms,
        angles='xy', scale_units='xy', scale=2, width=0.003,
        headwidth=4, headlength=5, pivot='tail', color='crimson', alpha=0.85, zorder=6
    )

    ax.plot(x_b_pc, y_b_pc, 's', color='royalblue', markersize=8, markeredgecolor='black')
    ax.quiver(
        x_b_pc, y_b_pc, v_b_x_kms, v_b_y_kms,
        angles='xy', scale_units='xy', scale=2, width=0.003,
        headwidth=4, headlength=5, pivot='tail', color='royalblue', alpha=0.85, zorder=6
    )

    pair_info = (
        f"Pair: {rank} |Score: {float(result['criteriaScore']):.2f} ({result['tier']})\n"
        f"θ: {float(result['angle']):.1f}° | Δt: {float(result['tbtDiff']):.3f} Myr\n"
        f"VR: {float(result['vRatio']):.2f}"
    )
    ax.text(
        0.05, 0.95, pair_info, transform=ax.transAxes, fontsize=9.5,
        verticalalignment='top',
        bbox=dict(facecolor='white', alpha=0.9, edgecolor='gray', linewidth=0.5, pad=4)
    )

    v_mag_a = math.hypot(v_a_x_kms, v_a_y_kms)
    ax.text(
        x_a_pc, y_a_pc - 6,
        f'v: {v_mag_a:.1f} km/s\n'
        f"d: {float(result['distAPc']):.0f} pc",
        ha='center', va='top', fontsize=8,
        bbox=dict(facecolor='white', alpha=0.85, edgecolor='crimson', linewidth=0.5, pad=1.0)
    )

    v_mag_b = math.hypot(v_b_x_kms, v_b_y_kms)
    ax.text(
        x_b_pc, y_b_pc - 7,
        f'v: {v_mag_b:.1f} km/s\n'
        f"d: {float(result['distBPc']):.0f} pc",
        ha='center', va='top', fontsize=8,
        bbox=dict(facecolor='white', alpha=0.85, edgecolor='royalblue', linewidth=0.5, pad=1.0)
    )

    ax.set_xlabel('Projected X Position [pc]', fontsize=10)
    ax.set_ylabel('Projected Y Position [pc]', fontsize=10)
    ax.legend(loc='upper right', fontsize=8, framealpha=0.9)
    plt.tight_layout()

    return _to_svg(fig)


def _cmd_plot(payload):
    result = payload['result']
    isochrone = payload.get('isochrone') or []
    rank = int(payload.get('rank') or 1)

    if not isochrone:
        raise ValueError('Isochrone data is required for the CMD plot')

    iso = np.asarray(isochrone, dtype=float)

    segments = []
    current = []
    previous = None

    for point in iso:
        if previous is not None and (
            abs(point[0] - previous[0]) > 0.5
            or abs(point[1] - previous[1]) > 0.5
        ):
            if current:
                segments.append(np.asarray(current, dtype=float))
            current = []

        current.append(point)
        previous = point

    if current:
        segments.append(np.asarray(current, dtype=float))

    total_points = sum(len(segment) for segment in segments)
    if total_points > MAX_ISOCHRONE_POINTS:
        for index, segment in enumerate(segments):
            target = max(2, int(round(len(segment) * MAX_ISOCHRONE_POINTS / total_points)))
            if len(segment) > target:
                sample = np.linspace(0, len(segment) - 1, target).astype(int)
                segments[index] = segment[sample]

    v_a = float(result['vA'])
    v_b = float(result['vB'])
    g_bp_a = float(result['gBpA'])
    g_rp_a = float(result['gRpA'])
    g_bp_b = float(result['gBpB'])
    g_rp_b = float(result['gRpB'])

    if v_a >= v_b:
        v_fast, v_slow = v_a, v_b
        bp_rp_fast = g_bp_a - g_rp_a
        bp_rp_slow = g_bp_b - g_rp_b
        mag_fast = g_bp_a
        mag_slow = g_bp_b
    else:
        v_fast, v_slow = v_b, v_a
        bp_rp_fast = g_bp_b - g_rp_b
        bp_rp_slow = g_bp_a - g_rp_a
        mag_fast = g_bp_b
        mag_slow = g_bp_a

    fig, ax = plt.subplots(figsize=(6, 9))
    ax.set_aspect(0.29)
    ax.invert_yaxis()
    ax.set_xlim(0, 4)
    ax.set_ylim(23, 6)
    ax.set_xlabel(r'$G_{\rm BP} - G_{\rm RP}$', fontsize=11)
    ax.set_ylabel(r'$G_{\rm BP}$ [mag]', fontsize=11)
    ax.grid(True, linestyle=':', alpha=0.4)

    for index, segment in enumerate(segments):
        if len(segment) < 2:
            continue

        x_clean = segment[:, 0]
        y_clean = segment[:, 1]

        ax.plot(
            x_clean, y_clean, 'r-', linewidth=1.2, zorder=3,
            label='Isochrone' if index == 0 else None
        )
        ax.fill_between(x_clean, y_clean - 0.1, y_clean + 0.1, color='red', alpha=0.15, zorder=2)
        ax.fill_between(
            x_clean, y_clean - 1.5, y_clean - 0.1,
            color='blue', alpha=0.15, zorder=2,
            label='Binary Sequence' if index == 0 else None
        )

    ax.scatter(
        bp_rp_fast, mag_fast, s=80, c='crimson', edgecolor='k', zorder=5,
        label=f'Fast (Single) | v = {v_fast:.1f} km/s'
    )
    ax.scatter(
        bp_rp_slow, mag_slow, s=80, c='royalblue', edgecolor='k', zorder=5,
        label=f'Slow (Binary) | v = {v_slow:.1f} km/s'
    )

    info_text = (
        f'Pair: {rank}\n'
        f"θ: {float(result['angle']):.1f}° | Δt: {float(result['tbtDiff']):.3f} Myr\n"
        f"VR: {float(result['vRatio']):.2f} | Score: {float(result['criteriaScore']):.2f}\n"
        f"Tier: {result['tier']}"
    )
    ax.text(
        0.05, 0.95, info_text, transform=ax.transAxes, fontsize=9.5,
        verticalalignment='top',
        bbox=dict(facecolor='white', alpha=0.9, edgecolor='gray', linewidth=0.5, pad=4)
    )

    ax.legend(loc='lower right', fontsize=7.5, framealpha=0.9)
    plt.tight_layout()

    return _to_svg(fig)


def generate_pair_plots(payload_json):
    payload = json.loads(payload_json)
    return json.dumps({
        'position': _position_plot(payload),
        'cmd': _cmd_plot(payload)
    })
