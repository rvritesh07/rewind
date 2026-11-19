// Revi — Rewind's paper buddy. Builds the icon as native Illustrator vector shapes, then saves it as .ai and exports
// SVG + PNG next to this script. Run in Illustrator: File > Scripts > Other Script... and pick this file.
// Idea: a speech bubble (an assistant that talks) shaped like a cassette (Rewind = the rewind button on a tape deck).
// The two tape reels are its eyes; the tape running between them is its smile. When Revi thinks, the reels spin.
#target illustrator
(function () {
  var S = 64; // artboard size (px); everything below is in a 64 x 64 grid, y measured from the top
  var here = new File($.fileName).parent;
  for (var i = app.documents.length - 1; i >= 0; i--) if (/^revi\./.test(app.documents[i].name)) app.documents[i].close(SaveOptions.DONOTSAVECHANGES);
  var doc = app.documents.add(DocumentColorSpace.RGB, S, S);
  doc.artboards[0].artboardRect = [0, S, S, 0];
  doc.rulerOrigin = [0, 0];
  function rgb(h) { var c = new RGBColor(); c.red = parseInt(h.substr(1, 2), 16); c.green = parseInt(h.substr(3, 2), 16); c.blue = parseInt(h.substr(5, 2), 16); return c; }
  var INK = rgb("#16181D"), SUN = rgb("#FFD43B");
  function Y(y) { return S - y; }
  function fill(p, c) { p.filled = true; p.fillColor = c; p.stroked = false; return p; }
  var L = doc.activeLayer; L.name = "Revi";

  // 1 — the body: a rounded "tape" bubble with a short tail at the bottom left, merged into one shape
  var body = fill(L.pathItems.roundedRectangle(Y(7), 4, 56, 43, 13, 13), INK); body.name = "body";
  var tail = fill(L.pathItems.add(), INK); tail.name = "tail";
  tail.setEntirePath([[11, Y(44)], [9.5, Y(59)], [27, Y(49.5)]]); tail.closed = true;
  var bg = L.groupItems.add(); tail.move(bg, ElementPlacement.PLACEATEND); body.move(bg, ElementPlacement.PLACEATEND);
  doc.selection = null; bg.selected = true;
  app.executeMenuCommand("Live Pathfinder Add"); app.executeMenuCommand("expandStyle");
  var merged = doc.selection[0]; merged.name = "bubble"; doc.selection = null;

  // 2 — two tape reels (the eyes): yellow disc, an ink hub with three sprocket teeth, a small yellow centre
  function reel(cx, cy, name) {
    var g = L.groupItems.add(); g.name = name;
    var r = 9.5; fill(g.pathItems.ellipse(Y(cy - r), cx - r, 2 * r, 2 * r), SUN).name = "disc";
    for (var k = 0; k < 3; k++) {
      var a = (k * 120 - 90) * Math.PI / 180, d = 4.3, w = 2.3, len = 2.8;
      var x = cx + d * Math.cos(a), y = cy + d * Math.sin(a);
      var t = fill(g.pathItems.roundedRectangle(Y(y - len / 2), x - w / 2, w, len, 0.8, 0.8), INK); t.name = "tooth";
      t.rotate(-(k * 120), true, false, false, false, Transformation.CENTER);
    }
    var h = 3.6; fill(g.pathItems.ellipse(Y(cy - h), cx - h, 2 * h, 2 * h), INK).name = "hub";
    var c = 1.3; fill(g.pathItems.ellipse(Y(cy - c), cx - c, 2 * c, 2 * c), SUN).name = "centre";
    return g;
  }
  reel(22, 27.5, "reel-left"); reel(42, 27.5, "reel-right");

  // 3 — the tape between the reels (the smile)
  var tape = L.pathItems.add(); tape.name = "tape";
  tape.setEntirePath([[20, Y(40.5)], [44, Y(40.5)]]);
  var p0 = tape.pathPoints[0], p1 = tape.pathPoints[1];
  p0.rightDirection = [26, Y(45.5)]; p1.leftDirection = [38, Y(45.5)];
  tape.filled = false; tape.stroked = true; tape.strokeColor = SUN; tape.strokeWidth = 2.5; tape.strokeCap = StrokeCap.ROUNDENDCAP;

  // save + export (SVG for the site, PNG for previews)
  var base = here.fsName + "/revi";
  doc.saveAs(new File(base + ".ai"));
  var svg = new ExportOptionsSVG(); svg.embedRasterImages = true; svg.fontSubsetting = SVGFontSubsetting.None;
  svg.coordinatePrecision = 2; svg.cssProperties = SVGCSSPropertyLocation.PRESENTATIONATTRIBUTES; svg.documentEncoding = SVGDocumentEncoding.UTF8;
  doc.exportFile(new File(base + ".svg"), ExportType.SVG, svg);
  var png = new ExportOptionsPNG24(); png.transparency = true; png.artBoardClipping = true; png.horizontalScale = png.verticalScale = 800;
  doc.exportFile(new File(base + "-512.png"), ExportType.PNG24, png);
  alert("Revi icon done: revi.ai, revi.svg and revi-512.png are next to the script.");
})();
