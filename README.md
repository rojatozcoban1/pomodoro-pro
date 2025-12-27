# Pomodoro (Vite + React)

Temiz arayüzlü Pomodoro zamanlayıcı. Görev listesi, aktif görev seçimi ve görev bazlı pomodoro sayacı içerir.  
Gündüz/Gece modu ve veriler LocalStorage ile kalıcıdır.

## Özellikler
- Çalışma / Mola modu (otomatik geçiş)
- Başlat / Duraklat / Sıfırla
- Klavye kısayolları:
  - `Space`: Başlat/Duraklat
  - `R`: Sıfırla
- Görevler:
  - Görev ekle / tamamla / sil
  - Göreve tıklayınca **Aktif görev** olur
  - Çalışma oturumu bitince aktif görevin **pomodoro sayısı +1**
- Gündüz / Gece modu
- LocalStorage ile kalıcı kayıt

## Kurulum
```bash
npm install
npm run dev

npm run build
npm run preview
