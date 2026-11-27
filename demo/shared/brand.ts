// I dati della scuola che compaiono nelle tre demo: nome, logo e sito (a
// cui rimanda il codice QR). Si cambiano qui, in un punto solo; il logo è
// in demo/assets/ in due versioni su fondo trasparente: logo.png (bianco,
// per il tema scuro) e logo-scuro.png (per il tema chiaro).

import logoOnDark from "../assets/logo.png";
import logoOnLight from "../assets/logo-scuro.png";
import { isLight } from "./palette";

export const brand = {
  /** Il tipo di scuola, scritto piccolo sopra il nome. */
  schoolKind: "Istituto Superiore",
  /** Il nome della scuola. */
  schoolName: "“Saraceno-Romegialli”",
  /** Una riga sotto il nome: la città. */
  schoolTagline: "Morbegno",
  /** Il laboratorio, per la demo del proiettore. */
  lab: "Laboratorio di Sistemi e Reti",
  /** Il sito della scuola: il codice QR porta qui. */
  website: "https://www.saracenoromegialli.edu.it/",
  /** Come scrivere il sito sotto il QR, senza https://. */
  websiteLabel: "www.saracenoromegialli.edu.it",
  /** Il logo: chiaro sul fondo scuro, scuro sul fondo chiaro. */
  logoUrl: isLight ? logoOnLight : logoOnDark,
};
