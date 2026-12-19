import React from "react";
import ReactDOM from "react-dom/client";
import ScanDemo from "./ScanDemo";
import "../index.css";

// Prototipo del escáner de cajas. Página aparte (/demo/), sin enlace desde la app.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ScanDemo />
  </React.StrictMode>
);
