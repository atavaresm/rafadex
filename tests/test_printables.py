import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "app.js").read_text()
LISTED = re.findall(r'pages: (\d+), size: "(\d+) MB",\n\s+about: "[^"]+", file: "([^"]+)"', APP)


def testEveryPrintableIsListedWithItsRealSize():
    files = {path.name: path for path in (ROOT / "printables").glob("*.pdf")}
    assert {name for _, _, name in LISTED} == set(files)
    for _, size, name in LISTED:
        assert int(size) == round(files[name].stat().st_size / 1e6)


def testPrintablesStayOutOfTheOfflineCaches():
    # The service worker stores every assets/ response; 20 MB PDFs must not be there.
    assert "printables" not in (ROOT / "sw.template.js").read_text()
    assert not list((ROOT / "assets").rglob("*.pdf"))
