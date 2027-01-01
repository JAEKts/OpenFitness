"""
Makes the row of moving exercises in the README, docs/exercises.svg, from the app's own drawings:

    python3 docs/pictures/exercises.py

The drawings are by Everkinetic and Bryl Lim, under CC BY-SA 4.0, and so is what this makes. See data/drawings.json.
"""
import json
from pathlib import Path

shown = ['Squat (Barbell)', 'Lateral Raise (Dumbbell)', 'Deadlift (Barbell)', 'Pull-Up', 'Bench Press (Barbell)']
room = 1080  # each drawing is 1000 wide

# The same colors as in the app, from the bottom up. They're in src/lib/palette.ts.
light = {'body': '#C6CDD2', 'cloth': '#5A6167', 'steel': '#DFE3E6', 'pad': '#4A5157', 'weight': '#C8202F'}
dark = {'body': '#8F989E', 'cloth': '#454D53', 'steel': '#C9CFD3', 'pad': '#59626A', 'weight': '#D93142'}
modes = {
    '': light | {'dark': '', 'line': '#22282C', 'wire': '#22282C', 'bar': '#DFE3E6'},
    '-dark': dark | {'dark': '', 'line': '#15181A', 'wire': '#8F989E', 'bar': '#C9CFD3'},
}

root = Path(__file__).resolve().parent.parent.parent
data = json.loads((root / 'data/drawings.json').read_text())
drawings = {
    name: [fills | {'line': path} for path, fills in zip(one['paths'], one['fills'], strict=True)]
    for one in data['drawings']
    for name in one['for']
}

# There and back, like in the app: 0.85 seconds for the start and the end, 0.2 for what's in between.
style = '''
.a,.b,.c{animation:2.1s step-end infinite}
.a{animation-name:a}.b{animation-name:b;opacity:0}.c{animation-name:c;opacity:0}
@keyframes a{0%{opacity:1}40.5%{opacity:0}}
@keyframes b{0%{opacity:0}40.5%{opacity:1}50%{opacity:0}90.5%{opacity:1}}
@keyframes c{0%{opacity:0}50%{opacity:1}90.5%{opacity:0}}
@media (prefers-reduced-motion:reduce){.a,.b,.c{animation:none}}
'''


def part(name: str, color: str, paths: dict) -> str:
    if name not in paths:
        return ''
    fill = 'fill="#0A1014" fill-opacity=".2"' if name == 'dark' else f'fill="{color}"'
    return f'<path d="{paths[name]}" {fill}/>'


for mode, colors in modes.items():
    groups = []
    for i, name in enumerate(shown):
        turns = [
            f'<g class="{turn}">' + ''.join(part(one, color, paths) for one, color in colors.items()) + '</g>'
            for turn, paths in zip('abc', drawings[name], strict=True)
        ]
        groups.append(f'<g transform="translate({i * room})">{"".join(turns)}</g>')
    label = ', '.join(name.split(' (')[0].lower() for name in shown)
    credit = 'Original exercise artwork by Everkinetic, expanded by Bryl Lim, changed for OpenFitness. CC BY-SA 4.0'
    (root / f'docs/exercises{mode}.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(shown) * room - 80} 1000" role="img" '
        f'aria-label="Exercises in motion: {label}"><!-- {credit} -->'
        f'<style>{style.strip()}</style>{"".join(groups)}</svg>\n'
    )
