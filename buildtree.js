const leafIndex = 0; // karena cuma 1 voter sekarang

const { pathElements, pathIndices } = tree.path(leafIndex);

fs.writeFileSync(
  path.join(__dirname, "../proofInput.json"),
  JSON.stringify({
    root: tree.root,
    pathElements,
    pathIndices
  }, null, 2)
);

