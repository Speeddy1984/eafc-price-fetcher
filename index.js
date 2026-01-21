const express = require("express");
const multer = require("multer");
const fs = require("fs");
const axios = require("axios");
const xlsx = require("xlsx");
const { parse } = require("csv-parse/sync");

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.static("public"));

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const csvContent = fs.readFileSync(req.file.path, "utf8");

    const records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
      relax_quotes: true
    });

    const ids = records.map(r => r.Id).filter(Boolean).map(String);

    const priceMap = new Map();
    const CHUNK = 50;

    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const url = `https://www.fut.gg/api/fut/player-prices/26/?ids=${chunk.join(",")}`;

      const r = await axios.get(url, {
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      for (const p of r.data.data || []) {
        priceMap.set(p.eaId, p.price);
      }

      await new Promise(r => setTimeout(r, 400));
    }

    const result = records.map(r => ({
      ...r,
      "FutGG Price (ps5)": priceMap.get(Number(r.Id)) ?? null
    }));

    const ws = xlsx.utils.json_to_sheet(result);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, "Players");

    const output = "result.xlsx";
    xlsx.writeFile(wb, output);

    res.download(output, "players_with_prices.xlsx");

  } catch (e) {
    console.error(e);
    res.status(500).send("Ошибка обработки файла");
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server started on", PORT));
