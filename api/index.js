/* تنها تابع سرورلس. vercel.json همهٔ /api/* را با ?__p=مسیر به این‌جا می‌فرستد؛
   منطق و مسیرها در api/_lib/routes.js است (پوشه‌های _ تابع جدا حساب نمی‌شوند). */
import { handle } from './_lib/routes.js'

export default function handler(req, res) {
  return handle(req, res)
}
