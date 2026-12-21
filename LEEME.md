# SelloCasa – import feeduri Kyero

## Cum funcționează
1. Agenția îți dă linkul feedului ei **Kyero XML** (Sooprema, Mobilia etc. îl generează din CRM).
2. Adaugi linkul în `feeds.json` (id, nume, link, `"activo": true`).
3. De 3 ori pe zi, GitHub citește toate feedurile și actualizează `data/listings.json`.
4. sellocasa.es citește fișierul ăsta direct de pe GitHub Pages.

Dacă o agenție vinde o casă și o scoate din feed, casa dispare automat și de pe SelloCasa.
Dacă feedul unei agenții dă eroare, anunțurile ei vechi rămân pe site până la următoarea citire reușită.
Anunțurile fără preț sau fără poze nu se publică.

## De ce nu consumă credite Netlify
- Citirea feedurilor rulează pe **GitHub Actions** (gratuit pentru un repo public).
- Datele stau pe **GitHub Pages** (gratuit).
- Pe Netlify e nevoie de **un singur deploy**, ca să adaugi `js/feed-listings.js` în site. Îl facem împreună cu restul modificărilor din lista de așteptare.
- Când adaugi agenții noi sau se actualizează anunțurile, nu mai e nevoie de deploy pe Netlify.

## Configurare (o singură dată, ~10 minute)
1. Îți faci cont gratuit pe github.com și creezi un repo public `sellocasa-datos`.
2. Urci în el conținutul acestui folder.
3. Settings → Pages → Source: branch `main`, folder `/ (root)`.
4. Actions → „Sincronizar feeds Kyero” → **Run workflow**, ca să-l testezi.
5. În `js/feed-listings.js` înlocuiești `USUARIO` cu numele contului tău de GitHub.

## Filtre detectate automat
Din caracteristicile și descrierea fiecărui anunț: garaj, terasă, lift, mobilat, grădină, piscină, animale permise, aer condiționat, boxă.
Plus cele din feed: vânzare/închiriere, tip, preț, camere, băi, m², certificat energetic, coordonate pentru hartă.
