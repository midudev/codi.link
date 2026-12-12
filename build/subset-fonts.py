"""Regenerate the optional Latin WOFF2 assets with fonttools[woff]."""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

directory = Path(__file__).resolve().parents[1] / "assets" / "fonts"
for style in ("", "Italic"):
    font = TTFont(directory / f"CascadiaCodePL{style}.woff2", recalcTimestamp=False)
    instantiateVariableFont(font, {"wght": 400}, inplace=True)
    options = subset.Options()
    options.name_IDs = ["*"]  # Keep the original copyright and license metadata.
    options.layout_features = ["*"]  # Keep code ligatures.
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[*range(0x370), *range(0x2000, 0x2300)])
    subsetter.subset(font)
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            name = record.toUnicode().replace("Cascadia Code PL", "Codi Mono Latin")
            record.string = name.replace("CascadiaCodePL", "CodiMonoLatin").encode(record.getEncoding())
    font.save(directory / f"CodiMonoLatin{style}.woff2")
