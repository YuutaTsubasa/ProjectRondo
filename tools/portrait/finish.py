"""Turns the PNGs rendered by tools/portrait into the game's portraits.

Usage: python tools/portrait/finish.py <folder with {male,female}-{face,stand}.png>

Writes public/portraits/knight-<hero>-face.webp (as rendered) and knight-<hero>-stand.webp (cropped to the
figure's outline plus a small margin, so the dialogue box can stand it from the floor at full height).
"""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'public' / 'portraits'
MARGIN = 12  # px kept around the standing figure, so the drop shadow is not cut off at its edge


def main(source: Path) -> None:
    for hero in ('male', 'female'):
        face = Image.open(source / f'{hero}-face.png').convert('RGBA')
        face.save(OUT / f'knight-{hero}-face.webp', quality=90, method=6)
        stand = Image.open(source / f'{hero}-stand.png').convert('RGBA')
        left, top, right, bottom = stand.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        box = (max(0, left - MARGIN), max(0, top - MARGIN), min(stand.width, right + MARGIN), bottom)
        stand.crop(box).save(OUT / f'knight-{hero}-stand.webp', quality=90, method=6)
        print(hero, face.size, stand.crop(box).size)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
