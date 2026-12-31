"""
Makes the row of moving exercises in the README, docs/exercises.svg, from the app's own drawings:

    python3 docs/pictures/exercises.py

The drawings are by Everkinetic and Bryl Lim, under CC BY-SA 4.0, and so is what this makes. See data/drawings.json.
"""
import json
from pathlib import Path

shown = ['Squat (Barbell)', 'Lateral Raise (Dumbbell)', 'Deadlift (Barbell)', 'Pull-Up', 'Bench Press (Barbell)']
inks = {'': '#1C1F22', '-dark': '#F4F3F0'}
room = 1080  # each drawing is 1000 wide

root = Path(__file__).resolve().parent.parent.parent
data = json.loads((root / 'data/drawings.json').read_text())
drawings = {name: one['paths'] for one in data['drawings'] for name in one['for']}

# There and back, like in the app: 0.85 seconds for the start and the end, 0.2 for what's in between.
style = '''
.a,.b,.c{animation:2.1s step-end infinite}
.a{animation-name:a}.b{animation-name:b;opacity:0}.c{animation-name:c;opacity:0}
@keyframes a{0%{opacity:1}40.5%{opacity:0}}
@keyframes b{0%{opacity:0}40.5%{opacity:1}50%{opacity:0}90.5%{opacity:1}}
@keyframes c{0%{opacity:0}50%{opacity:1}90.5%{opacity:0}}
@media (prefers-reduced-motion:reduce){.a,.b,.c{animation:none}}
'''
for mode, ink in inks.items():
    groups = []
    for i, name in enumerate(shown):
        paths = ''.join(f'<path class="{turn}" d="{path}"/>' for turn, path in zip('abc', drawings[name], strict=True))
        groups.append(f'<g transform="translate({i * room})">{paths}</g>')
    label = ', '.join(name.split(' (')[0].lower() for name in shown)
    credit = 'Original exercise artwork by Everkinetic, expanded by Bryl Lim, changed for OpenFitness. CC BY-SA 4.0'
    (root / f'docs/exercises{mode}.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(shown) * room - 80} 1000" fill="{ink}" '
        f'fill-rule="evenodd" role="img" aria-label="Exercises in motion: {label}"><!-- {credit} -->'
        f'<style>{style.strip()}</style>{"".join(groups)}</svg>\n'
    )
