# The README films

`docs/images/hero.gif` is drawn frame by frame from the real screenshots in `docs/images` and the logo in `static/icons/store-signal.svg`. No stock footage, no video clips.

It has four parts: quick cuts of the app, a wall of screens, the screens folding into the three dots of the logo, and the name with screens moving above and below it.

```sh
pip install numpy opencv-python-headless cairocffi   # plus ffmpeg and the Inter font
python docs/film/hero.py film.mp4
ffmpeg -i film.mp4 -vf "fps=15,scale=752:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" docs/images/hero.gif
```

`python docs/film/hero.py stills 1.2 4.3 6.6` saves single frames (still-1.20.png and so on) to check a change before a full render.


## The phone film

`docs/images/phone.gif` plays the real phone screens from `docs/images/quick-report.png` and `docs/images/mobile.png` inside a drawn phone. Each tap shows an orange ripple, as in the laptop film.

```sh
python docs/film/phone.py phone.mp4
ffmpeg -i phone.mp4 -vf "fps=15,scale=820:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" docs/images/phone.gif
```

## The problem chart

`docs/images/problem.svg` is drawn by `python docs/film/problem.py`. Its three numbers and their sources are listed in the README under "Why we built it".

## The laptop film

`docs/images/laptop.gif` shows the head office page on a laptop: it scrolls the home page, then clicks each tab with a ripple. The screens are full-page captures of the local preview.

```sh
npm --prefix static/dashboard run dev                       # in another terminal
python docs/film/laptop.py capture /tmp/lap                 # set CHROME to a Chrome path if Playwright has none
python docs/film/laptop.py render /tmp/lap laptop.mp4
ffmpeg -i laptop.mp4 -vf "fps=10,scale=840:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" docs/images/laptop.gif
```

## The agent tree

`docs/images/agent-tree.svg` shows the agent, its six jobs and all 24 actions. It reads the names from `manifest.yml`, and `test/agent-tree.test.js` fails if an action is missing or drawn twice.

```sh
python docs/film/tree.py
```

## The typewriter

`docs/images/rovo-heading.svg` types the heading "The agent in Rovo" letter by letter, with a blinking cursor. It is plain SVG with CSS animation, so GitHub plays it without JavaScript, and its background is clear for light and dark pages.

```sh
python docs/film/typewriter.py
```

## The privacy film

`docs/images/privacy.gif` shows a report going through the privacy layer before it reaches Gemini. The cleaned text in the film is not typed by hand: the script runs `redactText` from `src/domain/privacy.js` with node when it draws the film.

```sh
python docs/film/privacy.py privacy.mp4
ffmpeg -i privacy.mp4 -vf "fps=12,scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" docs/images/privacy.gif
```

## The LIVE banner

`docs/images/live.svg` is the green LIVE banner at the top of the README. It links to the install page.

```sh
python docs/film/live.py
```
