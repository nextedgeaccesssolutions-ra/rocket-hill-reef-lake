#!/usr/bin/env python3
"""Stage a 1200x630 Aurea share card as HTML (not under public/)."""
import random
from pathlib import Path

random.seed(11)

n = 46
margin_x = 56
span = 1200 - margin_x * 2
slot = span / n
body_w = 11

price = 100.0
bars = []
for i in range(n):
    # Quiet uptrend, a stall, a soft give-back — a practice tape, not a spike.
    if i < 18:
        drift = 0.55
    elif i < 30:
        drift = 0.05
    else:
        drift = -0.22
    change = drift + random.uniform(-1.7, 1.7)
    o = price
    c = price + change
    wick_up = random.uniform(0.25, 1.35)
    wick_dn = random.uniform(0.25, 1.35)
    h = max(o, c) + wick_up
    l = min(o, c) - wick_dn
    price = c
    bars.append((o, h, l, c))

vals = [v for bar in bars for v in bar]
lo, hi = min(vals), max(vals)
top, bot = 168, 500


def y(p: float) -> float:
    return bot - (p - lo) / (hi - lo) * (bot - top)


candle_svg = []
for i, (o, h, l, c) in enumerate(bars):
    cx = margin_x + slot * (i + 0.5)
    up = c >= o
    color = "#2FBF71" if up else "#EF4D4D"
    y1, y2 = y(h), y(l)
    by1, by2 = y(max(o, c)), y(min(o, c))
    bh = max(2.4, by2 - by1)
    # Fade candles that sit under the lockup so the word stays the subject.
    dist = abs(cx - 600) / 600
    opacity = 0.18 + 0.62 * min(1.0, dist * 1.35)
    candle_svg.append(
        f'<g opacity="{opacity:.3f}" stroke="{color}" fill="{color}">'
        f'<line x1="{cx:.1f}" y1="{y1:.1f}" x2="{cx:.1f}" y2="{y2:.1f}" stroke-width="1.4"/>'
        f'<rect x="{cx - body_w / 2:.1f}" y="{by1:.1f}" width="{body_w}" height="{bh:.1f}" rx="0.6"/>'
        f"</g>"
    )

html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
  @font-face {{
    font-family: "Cinzel";
    src: url("fonts/Cinzel-var.ttf") format("truetype");
    font-weight: 400 900;
    font-style: normal;
    font-display: block;
  }}
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  html, body {{
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #070B12;
  }}
  .stage {{
    position: relative;
    width: 1200px;
    height: 630px;
    background: linear-gradient(180deg, #0C1422 0%, #070B12 46%, #070B12 100%);
    color: #E6B34D;
  }}
  .stage svg.tape {{
    position: absolute;
    inset: 0;
  }}
  .glow {{
    position: absolute;
    left: 50%;
    top: 196px;
    width: 340px;
    height: 340px;
    transform: translate(-50%, -42%);
    background: radial-gradient(circle, rgba(230, 179, 77, 0.22) 0%, rgba(230, 179, 77, 0.06) 42%, transparent 70%);
    pointer-events: none;
  }}
  .scrim {{
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 50% 62% at 50% 48%, rgba(7, 11, 18, 0.78) 0%, rgba(7, 11, 18, 0.42) 48%, rgba(7, 11, 18, 0.05) 74%, transparent 100%);
    pointer-events: none;
  }}
  .frame {{
    position: absolute;
    inset: 26px;
    border: 1px solid rgba(230, 179, 77, 0.32);
    pointer-events: none;
  }}
  .lockup {{
    position: absolute;
    left: 0;
    right: 0;
    top: 118px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }}
  .coin {{
    width: 156px;
    height: 156px;
    filter: drop-shadow(0 10px 22px rgba(0, 0, 0, 0.45));
  }}
  h1 {{
    margin-top: 22px;
    font-family: "Cinzel", "Liberation Serif", serif;
    font-weight: 650;
    font-size: 122px;
    line-height: 0.9;
    letter-spacing: 0.2em;
    color: #E6B34D;
    text-indent: 0.2em;
  }}
  .rule {{
    width: 64px;
    height: 1px;
    margin-top: 22px;
    background: #E6B34D;
    opacity: 0.85;
  }}
  .tag {{
    margin-top: 16px;
    font-family: "Cinzel", "Liberation Serif", serif;
    font-weight: 500;
    font-size: 20px;
    letter-spacing: 0.46em;
    text-indent: 0.46em;
    color: #E8EDF7;
  }}
</style>
</head>
<body>
  <div class="stage">
    <svg class="tape" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g opacity="0.45">
        <line x1="70" y1="210" x2="1130" y2="210" stroke="#E8EDF7" stroke-opacity="0.08"/>
        <line x1="70" y1="315" x2="1130" y2="315" stroke="#E8EDF7" stroke-opacity="0.06"/>
        <line x1="70" y1="420" x2="1130" y2="420" stroke="#E8EDF7" stroke-opacity="0.08"/>
      </g>
      {''.join(candle_svg)}
    </svg>
    <div class="glow"></div>
    <div class="scrim"></div>
    <div class="frame"></div>
    <div class="lockup">
      <svg class="coin" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="face" cx="36%" cy="30%" r="72%">
            <stop offset="0%" stop-color="#F6E2A6"/>
            <stop offset="38%" stop-color="#E6B34D"/>
            <stop offset="100%" stop-color="#A97828"/>
          </radialGradient>
          <linearGradient id="rim" x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stop-color="#F8E7B4"/>
            <stop offset="40%" stop-color="#C9963A"/>
            <stop offset="100%" stop-color="#6E5018"/>
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="14.6" fill="url(#rim)"/>
        <circle cx="16" cy="16" r="12.55" fill="url(#face)"/>
        <circle cx="16" cy="16" r="11.55" fill="none" stroke="#7A581C" stroke-width="0.35" opacity="0.7"/>
        <path fill="#070B12" fill-rule="evenodd" d="M16 9.15 21.7 22.35h-3.05l-.95-2.7h-5.4l-.95 2.7H8.3L16 9.15zm0 5.05-1.62 4.15h3.24L16 14.2z"/>
        <ellipse cx="12.4" cy="6.7" rx="3.4" ry="1.05" fill="#FFFFFF" opacity="0.32"/>
      </svg>
      <h1>AUREA</h1>
      <div class="rule"></div>
      <div class="tag">PRACTICE DESK</div>
    </div>
  </div>
</body>
</html>
"""

out = Path("/workspace/.grok/og-card.html")
out.write_text(html)
print("wrote", out, "chars", len(html))
