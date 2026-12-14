import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import InstallAppButton from "./InstallAppButton";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/500.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "@fontsource/cairo/800.css";
import "./styles.css";
import "./premium.css";
import "./scopes.css";
import "./student-tabs.css";
import "./ui-polish.css";
import "./redemption-page-fix.css";
import "./sidebar-fixed.css";
import "./sidebar-no-scroll.css";
import "./behavioral-cycle-admin-fix.css";
import "./behavioral-report.css";
import "./executive-ui-v2.css";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    const swUrl=`${import.meta.env.BASE_URL}sw.js?v=58`;
    navigator.serviceWorker
      .register(swUrl,{updateViaCache:"none"})
      .then(async(registration) => {
        await registration.update().catch(()=>undefined);
        const waiting=registration.waiting;
        if(waiting) waiting.postMessage({type:"SKIP_WAITING"});
      })
      .catch(() => undefined);

    navigator.serviceWorker.addEventListener("controllerchange",()=>{
      const key="mishkat-sw-v58-reloaded";
      if(sessionStorage.getItem(key)==="1")return;
      sessionStorage.setItem(key,"1");
      window.location.reload();
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <InstallAppButton />
  </React.StrictMode>,
);
