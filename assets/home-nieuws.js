// Homepage: de drie nieuwste blogberichten live uit Wix Blog. Zonder verbinding blijven de vaste drie staan.
// De bestaande kaarten worden bijgewerkt (niet vervangen), zodat het hover-effect uit app.js blijft werken.
import { fetchPosts, postUrl, catLabel } from "./blog.js";

const EN = document.documentElement.lang === "en";
const grid = document.querySelector('[data-cms="nieuws"]');
const cards = [...document.querySelectorAll('[data-cms="nieuws"] a.post')];
if (cards.length) {
  fetchPosts().then((posts) => {
    if (!posts.length) {
      if (EN) grid?.closest("section")?.setAttribute("hidden", "");
      return;
    }
    cards.forEach((a, i) => {
      const p = posts[i];
      if (!p) { a.hidden = true; return; }
      a.hidden = false;
      a.href = postUrl(p);
      const cat = a.querySelector(".cat"), h = a.querySelector("h3");
      if (cat) cat.textContent = catLabel(p.cat);
      if (h) {
        h.textContent = p.title;
        if (EN && (p.language || "nl") === "nl") h.lang = "nl";
        else h.removeAttribute("lang");
      }
    });
  }).catch(() => {});
}
