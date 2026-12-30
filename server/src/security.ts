import helmet from "helmet";

// Biztonsági fejlécek. A CSP megmondja a böngészőnek, honnan tölthet be
// szkriptet, képet stb. Minden mást letilt, így egy becsempészett szkript nem fut le.
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'none'"],
      objectSrc: ["'none'"],
      formAction: ["'self'"],
      // Más oldal nem ágyazhatja be az appot.
      frameAncestors: ["'none'"],
      scriptSrc: ["'self'", "https://accounts.google.com/gsi/client"],
      connectSrc: ["'self'", "https://accounts.google.com/gsi/"],
      frameSrc: ["https://accounts.google.com/gsi/"],
      styleSrc: [
        "'self'",
        // A Google belépés gombja a saját stílusait az oldalba írja.
        "'unsafe-inline'",
        "https://accounts.google.com/gsi/style",
        "https://fonts.googleapis.com",
      ],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      // A receptlinkek előnézeti képei bármilyen oldalról jöhetnek.
      imgSrc: ["'self'", "https:", "http:", "data:", "blob:"],
    },
  },
  // A Google belépő ablakának vissza kell tudnia szólni az oldalnak.
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});
