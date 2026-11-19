// Revi — Rewind's answer helper. Five soft comets swirling backwards (counter-clockwise, a rewind), each one fading
// into its tail. Rewind's colours: day-sky blues into the brand blue, and one comet in Rewind's sun yellow.
// Run in Illustrator: File > Scripts > Other Script...  Saves revi.ai, exports revi.svg + revi-512.png next to it.
#target illustrator
(function () {
  var S = 40, C = 20;
  var here = new File($.fileName).parent;
  for (var i = app.documents.length - 1; i >= 0; i--) if (/^revi/.test(app.documents[i].name)) app.documents[i].close(SaveOptions.DONOTSAVECHANGES);
  var doc = app.documents.add(DocumentColorSpace.RGB, S, S);
  doc.artboards[0].artboardRect = [0, S, S, 0];
  function hex(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function rgb(a) { var c = new RGBColor(); c.red = a[0]; c.green = a[1]; c.blue = a[2]; return c; }
  function mix(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function Y(y) { return S - y; }
  var L = doc.activeLayer; L.name = "Revi";
  var tile = L.pathItems.roundedRectangle(Y(1), 1, 38, 38, 11, 11); tile.name = "tile"; tile.filled = true; tile.fillColor = rgb(hex("#F7F7F5")); tile.stroked = false;

  var COLS = ["#9FD0FF", "#5E9BFF", "#2F6BEA", "#1E4FD8", "#FFC928"]; // sky → brand blue, then the sun
  for (var k = 0; k < 5; k++) {
    var ang = 90 + k * 72, a = ang * Math.PI / 180, cx = C + 7.4 * Math.cos(a), cy = C - 7.4 * Math.sin(a);
    var e = L.pathItems.ellipse(Y(cy - 2.5), cx - 5.6, 11.2, 5); e.name = "comet " + (k + 1); e.stroked = false;
    var col = hex(COLS[k]);
    var g = doc.gradients.add(); g.name = "comet" + (k + 1); g.type = GradientType.LINEAR;
    g.gradientStops[0].color = rgb(mix(col, [255, 255, 255], 0.55)); g.gradientStops[0].rampPoint = 0; g.gradientStops[0].opacity = 0;
    g.gradientStops[1].color = rgb(col); g.gradientStops[1].rampPoint = 82; g.gradientStops[1].opacity = 100;
    var gc = new GradientColor(); gc.gradient = g; gc.angle = 0;
    e.filled = true; e.fillColor = gc;
    // the head leads counter-clockwise; the tail trails behind it
    e.rotate(ang + 90 + 180, true, true, true, false, Transformation.CENTER);
  }
  var base = here.fsName + "/revi";
  doc.saveAs(new File(base + ".ai"));
  var svg = new ExportOptionsSVG(); svg.embedRasterImages = true; svg.fontSubsetting = SVGFontSubsetting.None;
  svg.coordinatePrecision = 2; svg.cssProperties = SVGCSSPropertyLocation.PRESENTATIONATTRIBUTES; svg.documentEncoding = SVGDocumentEncoding.UTF8;
  doc.exportFile(new File(base + ".svg"), ExportType.SVG, svg);
  var png = new ExportOptionsPNG24(); png.transparency = true; png.artBoardClipping = true; png.horizontalScale = png.verticalScale = 1280;
  doc.exportFile(new File(base + "-512.png"), ExportType.PNG24, png);
  alert("Revi icon done.");
})();
