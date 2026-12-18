# Order Printer

A small Windows desktop app that pulls your open Shopify orders and prints, in one click:

- a **packing slip** to your regular printer (Letter or A4), and
- a **label** to your label printer (any size, 4×6 in by default),

at the same time, without the print dialog.

It can also send **shipping label PDFs** (for example the ones you buy in Shopify Shipping) straight to the label printer, either with *Print label PDF…* or automatically by watching your Downloads folder.

## 1. Get your label printer working on the PC

The app prints to any printer that Windows can see. Check **Settings > Bluetooth & devices > Printers & scanners**.

- **USB label printers** (Munbyn, Rollo, Zebra, Brother QL, DYMO, iDPRT, etc.): plug in by USB and install the Windows driver from the maker's site. Open the printer's *Printing preferences* and set the paper size to your label size (for example 4×6 in / 100×150 mm).
- **Bluetooth or Wi-Fi only printers**: many can be added in Windows the same way. Some cheap thermal printers only work through their phone app; those can't be driven from a PC.

- **Phomemo PM-241-BT**: connect it with its USB cable (the Bluetooth link is for the Labelife phone app), install the Windows driver from phomemo.com/pages/drivers (search PM-241), then set the paper size to 4×6 / 100×150 in Printing preferences.
- **Epson EcoTank (e.g. L3270)**: add it over Wi-Fi or USB with Epson's driver as usual.

Print a test page from Windows before using the app.

## 2. Connect your Shopify store

The app reads orders through the Shopify Admin API. You need **one** of these:

**A. Dev Dashboard app (for new setups)**
1. Go to the Shopify Dev Dashboard (dev.shopify.com), create an app in the same organization as your store.
2. In the app's version, add the access scope `read_orders`. Because the app shows customer names and addresses, also request protected customer data access for name and address fields.
3. Release the version and install the app on your store.
4. Copy the **Client ID** and **Client secret** from the app's Settings into Order Printer. The app swaps them for a 24-hour token itself (client credentials grant).

**B. Existing admin custom app token** – if you already have an Admin API access token (`shpat_…`) with `read_orders`, paste it into *Admin API access token* instead.

Secrets are stored encrypted with Windows' credential protection (Electron `safeStorage`).

## 3. Use it

1. Open **Settings**: enter your store address, choose the packing slip printer and the label printer, set the label size, and Save.
2. On **Orders**, press *Refresh orders*, tick orders, then:
   - **Print slip + label** – slip to the regular printer and label to the label printer at the same time.
   - **Print slips** / **Print address labels** – just one of them.
   - **Print label PDF…** – pick downloaded shipping label PDFs and send them to the label printer.
   - *Preview Slip* / *Preview Label* opens what will be printed in your browser.

### Auto-print shipping labels
Turn on *Watch a folder* in Settings and point it at your Downloads folder. When a new PDF whose name contains the text you set (default `label`) appears, it goes straight to the label printer. So: buy the label in Shopify, download it, and it prints.

> Shopify doesn't let other apps download the postage labels it sells, so the PDF has to come from your browser download. The *address labels* this app makes itself contain the customer's address only, not postage.

## Run from source

```
npm install
npm start          # run the app
npm test           # unit tests
npm run dist       # build a Windows installer and portable .exe into dist/
```

Built with Electron. PDFs are printed through `pdf-to-printer` (bundled SumatraPDF).
