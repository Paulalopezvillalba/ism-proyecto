import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { Fraunces_900Black } from "@expo-google-fonts/fraunces";
import {
  NunitoSans_400Regular,
  NunitoSans_700Bold,
  NunitoSans_800ExtraBold,
} from "@expo-google-fonts/nunito-sans";

type PdfFont = { family: string; weight: number; source: number };

// Mismas fuentes que usa la app (ver theme/typography.ts)
const FONTS: PdfFont[] = [
  { family: "Fraunces", weight: 900, source: Fraunces_900Black as number },
  { family: "Nunito Sans", weight: 400, source: NunitoSans_400Regular as number },
  { family: "Nunito Sans", weight: 700, source: NunitoSans_700Bold as number },
  { family: "Nunito Sans", weight: 800, source: NunitoSans_800ExtraBold as number },
];

let cachedCss: string | null = null;

async function fontToBase64(source: number): Promise<string> {
  const asset = Asset.fromModule(source);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  return new File(uri).base64Sync();
}

/**
 * CSS con las fuentes de Trady incrustadas en base64.
 * Se calcula una sola vez; si falla devuelve "" y el PDF usa fuentes de reserva.
 */
export async function getPdfFontCss(): Promise<string> {
  if (cachedCss !== null) return cachedCss;

  try {
    const faces = await Promise.all(
      FONTS.map(async (font) => {
        const data = await fontToBase64(font.source);
        return `@font-face{font-family:"${font.family}";font-weight:${font.weight};font-style:normal;font-display:block;src:url(data:font/ttf;base64,${data}) format("truetype");}`;
      })
    );

    cachedCss = faces.join("\n");
    return cachedCss;
  } catch (e) {
    console.warn("No se pudieron incrustar las fuentes en el PDF:", e);
    return "";
  }
}