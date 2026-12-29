// First light: draw a few things on the screen canvas and save a picture.
(async () => {
  const cv = document.getElementById('board'), g = cv.getContext('2d');
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  g.fillStyle = '#f4ead2'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = 'crimson'; g.beginPath(); g.arc(150, 150, 80, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#0b1e3a'; g.lineWidth = 6; g.strokeRect(300, 80, 200, 140);
  g.font = '700 30px "Grenze Gotisch","Alegreya Sans",serif'; g.fillStyle = '#0b1e3a'; g.fillText('Kindlemark — first light ☀', 40, 320);
  g.font = '16px "Alegreya Sans",sans-serif'; g.fillText('The quick brown fox jumps over the lazy dog. AV To fi fl', 40, 360);
  console.log(JSON.stringify({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, gpu: KHost.gpu, tm: g.measureText('Hello').width }));
  await KTest.frames(2);
  KTest.shot(KTest.args[0]);
  console.log('stats', KHost.stats());
  KTest.exit(0);
})();
