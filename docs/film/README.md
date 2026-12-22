# The README film

`docs/images/hero.gif` is drawn frame by frame from the real screenshots in `docs/images` and the logo in `static/icons/store-signal.svg`. No stock footage, no video clips.

It has four parts: quick cuts of the app, a wall of screens, the screens folding into the three dots of the logo, and the name with screens moving above and below it.

```sh
pip install numpy opencv-python-headless cairocffi   # plus ffmpeg and the Inter font
python docs/film/hero.py film.mp4
ffmpeg -i film.mp4 -vf "fps=15,scale=752:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" docs/images/hero.gif
```

`python docs/film/hero.py stills 1.2 4.3 6.6` saves single frames (still-1.20.png and so on) to check a change before a full render.

