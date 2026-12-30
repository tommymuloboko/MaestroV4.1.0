# Station country, currency and VAT

Open **Settings → General Settings → Station Config → Country, currency & VAT** with the `settings.stations` permission. Select the country, check the currency and standard rate, review both VAT switches and choose **Save country settings**. Zambia is the default. The registration and fuel switches retain their previous values when changing country.

| Station country | Currency | Standard VAT | Rate source |
| --- | --- | ---: | --- |
| Zambia | ZMW (K) | 16% | [PwC Tax Summaries](https://taxsummaries.pwc.com/zambia/corporate/other-taxes) |
| Angola | AOA (Kz) | 14% | [PwC Tax Summaries](https://taxsummaries.pwc.com/angola/corporate/other-taxes) |
| Botswana | BWP (P) | 14% | [PwC Tax Summaries](https://taxsummaries.pwc.com/Botswana/Corporate/Other-taxes) |
| Democratic Republic of the Congo | CDF (FC) | 16% | [PwC Tax Summaries](https://taxsummaries.pwc.com/democratic-republic-of-the-congo/corporate/other-taxes) |
| Malawi | MWK (MK) | 17.5% | [Malawi Revenue Authority](https://www.mra.mw/admin/storage/download_files/1767960417_Value%20Adde%20Tax%20%28Amendment%29%20%28NO.%202%29%20ACT.pdf) |
| Mozambique | MZN (MT) | 16% | [PwC Tax Summaries](https://taxsummaries.pwc.com/mozambique/corporate/other-taxes) |
| Namibia | NAD (N$) | 15% | [PwC Tax Summaries](https://taxsummaries.pwc.com/Republic-of-Namibia/Corporate/Other-taxes) |
| Tanzania (Mainland) | TZS (TSh) | 18% | [PwC Tax Summaries](https://taxsummaries.pwc.com/tanzania/corporate/other-taxes) |
| Zimbabwe | ZWG (ZiG) | 15.5% | [ZIMRA](https://www.zimra.co.zw/domestic-taxes/vat/mechanics-of-vat) |

The presets use [currency codes](https://www.iban.com/currency-codes) including [ZWG for Zimbabwe Gold](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/amendments/dl-currency-iso-amendment-177.pdf). The desktop and service share `server/access/countryProfiles.json`. Review presets when tax rules change. Rates do not update over the internet.

## Before the first sale

- Review the station's registration and the tax treatment of fuel and shop products. With **Station is VAT registered** off, checkout records zero VAT. With **Apply standard VAT to taxable fuel** off, checkout excludes fuel from the taxable total. Individual product exclusions still apply.
- Maestro extracts VAT from inclusive prices after applicable discounts. For example, a taxable price of MK 117.50 includes MK 17.50 at the Malawi preset. The presets cover standard VAT only. Check for reduced rates, exemptions and special schemes before use. The Tanzania preset covers the mainland.
- Change country between shifts. Prices, stock costs and balances keep their numeric values. There is no foreign exchange conversion. Check prices and balances before reopening sales. Reprints use the original sale's saved currency and VAT. Older records without currency details may display in the current station currency.

## Station rollout

Deploy matching desktop and station versions. Follow START-HERE.txt in the station update and test on a staging database with simulated pumps. Verify that all tills show **Station settings**, select the correct station, then check an inclusive sale, its receipt and a reprint. If settings change during payment, refresh the till and review the tender again.

**This PC only** means the older service has no shared country settings. A local preference cannot change the station's checkout calculations. Install the updated service and save the station settings before taking payments.
