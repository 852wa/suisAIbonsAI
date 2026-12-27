# suisAIbonsAI 水彩盆栽

A watercolour bonsai generator that runs in the browser, with ink and solid 3D views. → **[Open it](https://852wa.github.io/suisAIbonsAI/)** | [日本語](README.md)

*Suisai* means watercolour. Trunk, branches, leaves, flowers and pot are all computed; there are no images or model files.
One bud opens each day, and the weather of 365 days stays in the shape of the tree. That is why the year can be read back from the finished shape.

![A cherry, a pine and a maple in watercolour](media/cover.png)

![A trunk rises, branches spread, and a year of buds opens](media/growth.gif)

## One tree, eight different years

These maples are genetically identical. Each lived through the actual weather of 2025 in a different city.

![The same maple after a year in Singapore, Naha, Cairo, Sydney, Tokyo, London, Sapporo and Reykjavik](media/places.jpg)

Top: Singapore, Naha, Cairo, Sydney. Bottom: Tokyo, London, Sapporo, Reykjavik.

## Watercolour and ink

Every tree is 3D underneath. This is not a filter over a photo: the tree is repainted on paper for every angle you view it from.

![Bonsai painted in watercolour and ink](media/looks.jpg)

Leaves born on rainy days bleed into the paper, while leaves of dry days keep their edges. The weather shows in the brushwork too.

![The same maple after a year in rainy Singapore and dry Cairo](media/rain.jpg)

Left to right: Singapore and Cairo in ink, then Singapore and Cairo in watercolour. Add `?look=ink` or `?look=solid` to the address to open in that style.

## What you can do

- **Grow.** Every click on "Grow a new bonsai" gives a different tree. Choose from 12 species and 12 traditional styles.
- **Breed.** Click a child you like and it becomes the next parent. Trees on the shelf can be crossed.
- **Read.** Save a tree as 3D data (GLB), open it again, and 365 days of weather come back from the shape of its leaves. The values are written nowhere in the file.
- **Bend.** Pull a leaf longer and that day turns out to have been rainy. Sweep it sideways and it was windy. Edit the shape and the past changes.
- **Paint.** Switch between Watercolour, Ink and Solid. The brush stays dry while you turn the tree; when it stops, water soaks into the paper.
- **Keep a diary.** "My days" starts from a bare tree and adds one bud a day. After 365 days you have a bonsai of your year.
- **Film.** Press "Video (MP4)" and choose wide (16:9), square (1:1) or tall (9:16). The growth of the tree you are looking at is replayed and recorded. You get a clip of about 10 seconds and can go straight on to posting it to X.
- **Take it with you.** GLB files open in Blender and other 3D software. PNG export is included.

![The app](media/screen.jpg)

## Twelve styles

![All twelve styles](media/styles.jpg)

Chokkan, moyogi, shakan, bankan / sokan, kabudachi, hokidachi, bunjin / fukinagashi, han-kengai, kengai, yose-ue

The species are impressions that borrow the look of real leaves and flowers. They are not botanically exact models.

## Five traces a day leaves in its shoot

| The day | The shape it leaves |
|---|---|
| Amount of light | On dark days the shoot stretches in search of light |
| Side of the light | More morning light leans it east, more evening light leans it west |
| Rain | Leaves born on rainy days are large |
| Wind | Leaves sweep downwind and the shoot stays short |
| Warmth | Leaves close on cold days and open on warm ones |

Foliage pads grow like tree rings, with January at the centre and December at the rim. The rules, their sources and the invented parts are described in [docs/MODEL.md](docs/MODEL.md) (Japanese).

## Run it locally

You need Node.js 20 or later. There is nothing to install and no build step.

```
node tools/serve.mjs
npm test
```

Video export needs a recent Chrome, Edge or Safari. Browsers that cannot make MP4 fall back to WebM, which X does not accept.

The tests export 144 trees (12 species × 12 styles), read each one back, and check that all 365 days match within 0.5%.

## Privacy

Everything is computed in your browser. Your days and notes are never sent anywhere, and videos are made in the browser too. X (or the share sheet on phones) opens only when you press Post to X.

## Credits

- [Weather data by Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), summarised by day in `src/places.js`.
- [PlantStudio](https://github.com/pdfernhout/plantstudio-js) by Cynthia F. Kurtz and Paul D. Fernhout, a pioneering program that grows plants day by day, was the starting point for study. No code or data from it is used, and its authors have not endorsed this project. See [docs/STUDY.md](docs/STUDY.md) (Japanese).
- [Inkwash](https://github.com/johnowhitaker/inkwash) by Jonathan Whitaker (MIT) inspired the watercolour and ink looks with its idea that ink flows only where the paper is wet. The rendering code here was written for this project.

## License

[MIT](LICENSE). The weather records in `src/places.js` are CC BY 4.0. Use the bonsai you grow however you like.
