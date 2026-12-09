// Rate limit memory sederhana (1 klaim per 12 jam per address)
const faucetClaims = new Map();

app.post("/api/faucet", async (req, res) => {
  try {
    const { address } = req.body;

    if (!address || !ethers.isAddress(address)) {
      return res.status(400).json({ error: "Alamat dompet tidak valid." });
    }

    const normalized = address.toLowerCase();
    const now = Date.now();
    const lastClaim = faucetClaims.get(normalized);

    // Proteksi rate limit: 12 jam cooldown
    if (lastClaim && now - lastClaim < 12 * 60 * 60 * 1000) {
      const remainingMinutes = Math.ceil((12 * 60 * 60 * 1000 - (now - lastClaim)) / 60000);
      return res.status(429).json({
        error: `Dompet ini sudah klaim. Tunggu ${remainingMinutes} menit lagi.`,
      });
    }

    // Gunakan signer / relayer wallet yang sudah aktif di server relayer
    // atau gunakan wallet funder dari private key relayer yang ada
    const amountToSend = ethers.parseEther("0.005");

    const balance = await relayerWallet.provider.getBalance(relayerWallet.address);
    if (balance < amountToSend) {
      return res.status(503).json({ error: "Saldo wallet server sedang tidak mencukupi." });
    }

    // Kirim Base Sepolia ETH
    const tx = await relayerWallet.sendTransaction({
      to: address,
      value: amountToSend,
    });

    faucetClaims.set(normalized, now);

    console.log(`[Faucet] Mengirim 0.005 ETH ke ${address} | Tx: ${tx.hash}`);

    return res.json({
      success: true,
      txHash: tx.hash,
      amount: "0.005 ETH",
    });
  } catch (err) {
    console.error("[Faucet Error]:", err);
    return res.status(500).json({ error: err.message || "Gagal memproses klaim faucet." });
  }
});
