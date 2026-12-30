import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./auth.jsx";
import { UIProvider } from "./components/ui.jsx";
import "./styles/app.css";

document.documentElement.dataset.theme = localStorage.getItem("theme") || "light";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <UIProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </UIProvider>
  </BrowserRouter>
);
