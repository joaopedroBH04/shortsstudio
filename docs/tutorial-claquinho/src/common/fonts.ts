import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadArchivoBlack } from "@remotion/google-fonts/ArchivoBlack";
import { loadFont as loadArchivo } from "@remotion/google-fonts/Archivo";

const { fontFamily: jakarta } = loadJakarta("normal", { weights: ["800"] });
const { fontFamily: archivoBlack } = loadArchivoBlack();
const { fontFamily: archivo } = loadArchivo("normal", { weights: ["900"] });

export const FONT_CAPTION = jakarta;
export const FONT_BIG = archivoBlack;
export const FONT_TAG = archivo;
