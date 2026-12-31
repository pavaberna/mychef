# MyChef

Receptgyűjtő webapp, amelyet egy háztartás közösen használhat: receptek, heti menü és bevásárlólista egy helyen.

## Funkciók

- **Receptek:** hozzávalókkal, leírással, képpel és linkkel, kereshető listában.
- **Menütervező:** a receptek húzással kerülnek a napokra. Az elmúlt napok ételei bekerülnek a főzési naplóba.
- **Bevásárlólista:** a kiválasztott receptekből áll össze, mértékegység-átváltással és saját tételekkel. A pipák a háztartás minden tagjánál látszanak.
- **Háztartások:** minden háztartás csak a saját adatait látja. A tagokat a háztartás kezelője veszi fel.
- **Belépés:** Google-fiókkal, csak annak, akit már felvettek. A felhasználókat az admin kezeli.

## Indítás

1. Az `.env.example` másolata legyen `.env` néven, kitöltve:
   - `GOOGLE_CLIENT_ID`: a Google Cloud Console-ban létrehozott kliens azonosítója
   - `ADMIN_EMAIL`: az admin Google-címe
2. Indítás Dockerben, a 8090-es porton:

   ```bash
   docker compose up -d --build
   ```

Az adatbázis táblái az első induláskor maguktól létrejönnek.

## Fejlesztés

```bash
npm install
npm install --prefix server
npm install --prefix client
docker compose up -d --wait db
npm run dev
```

Tesztek (futó Docker kell hozzá):

```bash
npm test --prefix server
```
