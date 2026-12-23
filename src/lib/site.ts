// Сайтын үндсэн хаяг — metadataBase, sitemap, robots, OG зургийн бүрэн URL-д ашиглана.
// SITE_URL тохируулаагүй бол Vercel-ийн production домэйн, эцэст нь www.lig.mn.
const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE_URL = (process.env.SITE_URL || (vercelProd ? `https://${vercelProd}` : 'https://www.lig.mn')).replace(/\/+$/, '');
