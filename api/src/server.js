import "dotenv/config";
import { buatApp } from "./app.js";

const port = Number(process.env.PORT) || 3001;

buatApp().listen(port, () => {
  console.log(`Makmur API jalan di http://localhost:${port}`);
  console.log(`Cek: curl http://localhost:${port}/api/health`);
});
