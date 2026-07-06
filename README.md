# Đua Bò Bảy Núi — H5 Web Game

Game đua bò vùng Bảy Núi: **Vòng Hô** (giữ làn) + **Vòng Thả** (châm bò đúng nhịp, giẫm bừa).

**Phiên bản hiện tại:** `1.7.0-beta` · Service worker cache: `jockey-v1.7-beta`

## Chạy game (local)

```bash
npm run generate-assets   # lần đầu hoặc sau đổi script asset
npm start                 # http://localhost:8080
```

Hoặc:

```bash
npx serve -p 8080
```

Sau khi cập nhật code, **hard refresh** để tải bản mới: `Ctrl+Shift+R` (Windows) hoặc xóa cache site trong cài đặt trình duyệt nếu vẫn thấy bản cũ (PWA/service worker).

## Cấu trúc

```
jockey/
├── index.html          # Entry H5
├── kichban_goc.md      # Kịch bản gốc
├── kichban_toi_uu.md   # GDD tối ưu
├── data/
│   ├── campaign.json   # 4 giải, 12 trận
│   ├── constants.json  # Tham số gameplay
│   ├── skills.json     # Kỹ năng nài bò
│   └── buffs.json      # Bùa meta
├── assets/
│   ├── sprites/        # PNG bò (player, opponent, boss)
│   ├── audio/          # Trống Chhay-dăm WAV
│   └── icons/          # PWA icons
├── scripts/
│   └── generate-assets.mjs
├── manifest.webmanifest
├── sw.js               # Service worker (offline)
├── src/
│   ├── main.js         # Bootstrap
│   ├── Game.js         # State machine trận đấu
│   ├── HoRound.js      # Vòng Hô
│   ├── ChaseRound.js   # Vòng Thả
│   ├── AI.js           # Đối thủ
│   ├── UI.js           # Menu, HUD, kết quả
│   └── ...
└── css/styles.css
```

## Luật chơi

### Vòng Hô (giữ làn)

- **Giữ ngón**, kéo bám **vòng vàng** chạy quanh sân.
- Xa vòng ~0.5 giây, **thả tay**, hoặc **không chạm** = 1 lệch (có cooldown, không spam).
- **3 lệch liên tiếp** hoặc **5 lệch tổng** → thua ngay.
- **Nhuệ Khí** cao (bám Perfect lâu) → buff tốc đầu Vòng Thả.

### Vòng Thả (châm bò)

- **Chạm bất kỳ đâu trên màn hình** khi **vạch trắng** trên thanh nhịp ở đúng vùng (không cần chạm trực tiếp vào thanh).

| Vạch trắng ở | Kết quả | Đuổi (chaser) |
|--------------|---------|----------------|
| **Vàng** (giữa) | **Xà-lót** | Thu −0.8 m |
| **Xanh** (hai bên vàng) | **Khá** | Thu −0.4 m |
| **Xám** (hai đầu) | **Trượt** | Không tiến (+ hồi Sức Bò nhẹ) |

- **3 Xà-lót liên tiếp** → combo **Sét Bùn!**
- **Sức Bò** thấp: vùng vàng **thu hẹp** trên thanh và trong logic.

### Thắng / thua

- **Đuổi (chaser):** thu khoảng cách bừa về **0** để giẫm bừa đối thủ.
- **Chạy (evader):** qua đích với khoảng cách bừa **> 0.3 m**.

### Campaign (12 trận)

| Giải | Trận | Mở khóa |
|------|------|---------|
| Phum Sóc | 3 | 0 sao |
| Tri Tôn | 4 | 5 sao |
| Tà Pạ | 4 | 12 sao |
| Lửa Bảy Núi (boss) | 1 | 20 sao |

Tối đa **36 sao**. Thắng boss → màn **Vô Địch** + badge 🏁 trên màn chọn giải.

### Tiến trình & reset

- Lưu trong `localStorage` key `jockey_progress` (sao, Nhuệ Khí, bùa, `bossDefeated`, v.v.).
- Tên nài: `jockey_player_name`.

**Xóa tiến trình** (DevTools → Console):

```javascript
localStorage.removeItem('jockey_progress');
localStorage.removeItem('jockey_player_name');
location.reload();
```

## Deploy beta (Vercel)

Repo là **static site** — không cần backend.

### 1. Push GitHub

```bash
git init
git add .
git commit -m "Beta 1.7.0 — PWA deploy ready"
git remote add origin https://github.com/<user>/jockey.git
git push -u origin main
```

(`assets/` đã có PNG/WAV — `npm run generate-assets` chạy lại trên Vercel khi build.)

### 2. Vercel

1. [vercel.com](https://vercel.com) → **Add New Project** → import repo
2. Framework: **Other** (đã có `vercel.json`)
3. Build: `node scripts/generate-assets.mjs` · Output: `.`
4. Deploy → nhận URL `https://….vercel.app`

### 3. Hướng dẫn tester beta

1. Mở link HTTPS **có mạng**, đợi vào menu (badge **BETA 1.7.0-beta**)
2. **Cài app:** Menu → **📲 Cài lên màn hình** (Android Chrome) hoặc Safari → Thêm vào Màn hình chính (iOS)
3. Tắt mạng → mở lại từ icon → chơi offline
4. Góp ý: lỗi UI, Vòng Hô/Thả, máy + trình duyệt

### Cập nhật bản mới

- Đổi `APP_VERSION` trong `src/version.js`
- Bump `CACHE` trong `sw.js` (ví dụ `jockey-v1.7.1-beta`)
- Push → Vercel redeploy → tester **mở online 1 lần** + hard refresh

## Checklist QA mobile

Dùng **Chrome Android** (hoặc Safari iOS) sau khi `npx serve` hoặc deploy HTTPS. Bật **hard refresh** lần đầu.

### Cài đặt & shell

- [ ] Mở URL, splash hiện, chạm → vào menu (không kẹt màn đen)
- [ ] Canvas **full màn** — không còn chữ splash (“NÚI”) lẫn khi vào Vòng Hô
- [ ] PWA: nút **Cài lên màn hình** (nếu có) → mở standalone, chơi offline sau lần tải đầu
- [ ] Xoay ngang/dọc: layout không vỡ; resize không để canvas trống trên menu/campaign

### Luồng cơ bản (Trận 1 — Phum Sóc)

- [ ] Tutorial lần đầu → campaign → loadout → pre-race (đếm ngược) → Vòng Hô
- [ ] Vòng Hô: giữ ngón bám vòng, HUD cập nhật Nhuệ Khí / lệch làn
- [ ] Vòng Thả: HUD ghi “vạch trắng ở vàng · xanh = Khá · xám = Trượt”
- [ ] Chạm khi vạch **vàng** → “Xà-lót! (−0.8m)”; **xanh** → “Khá”; **xám** → “Trượt”
- [ ] Thắng/thua → màn kết quả → về campaign

### Touch & hiệu năng

- [ ] Chạm Vòng Hô không bị HUD chặn (trừ vùng hud-top)
- [ ] Chạm Vòng Thả nhận trên toàn màn (trừ nút skill/Hăng Máu)
- [ ] Không lag rõ trên màn DPR cao (2x–3x); không nhấp nháy nền canvas ở menu/pre-race
- [ ] Âm thanh bật/tắt từ menu hoạt động

### Nội dung & meta

- [ ] Mở khóa giải theo sao (🔒 hiển thị đúng)
- [ ] Cửa hàng bùa, chọn bùa loadout, thắng nhận 🔥
- [ ] Bùa thử lại 🍀 (nếu có) tiếp tục từ Vòng Thả
- [ ] Thắng boss: màn **VUA BẢY NÚI**, BXH boss, badge 🏁 campaign

### Regression (bug đã sửa)

- [ ] Pre-race + match_end: overlay không chồng canvas game cũ
- [ ] Sau thua/thắng: không còn Vòng Hô/Vòng Thả chạy ngầm dưới overlay
- [ ] `_clearCanvas` + DPR: toàn bộ frame game vẽ đúng tỷ lệ (không chỉ góc trái)

## Tạo lại asset (tùy chọn)

```bash
node scripts/generate-assets.mjs
```

## Lịch sử phiên bản (tóm tắt)

### v1.7.0-beta — Deploy & PWA

- Asset generate + commit; `vercel.json`, `.gitignore`, `package.json` gọn
- SW cache đủ module (`pwa.js`, `version.js`); badge BETA trên splash/menu

### v1.6 — Scene & thanh nhịp

- Vùng **vàng/xanh/xám** trên thanh khớp logic hit
- `_setScene()` gom clear canvas; bỏ vẽ backdrop mỗi frame ở menu/pre-race
- Fix DPR khi clear canvas (v1.5)

### v1.5 — UX & kết campaign

- HUD Vòng Thả: vàng / xanh / xám
- Màn **Vô Địch** sau boss, badge campaign
- Feedback tiếng Việt (Xà-lót, Khá, Trượt)

### v0.4 – v1.0

- Particle, mưa, boss 3 hồi, BXH, meta bùa, sprite pixel, PWA, Trống Chhay-dăm — xem các mục cũ trong git hoặc `kichban_toi_uu.md`

## Tài liệu thiết kế

Xem `kichban_toi_uu.md` cho GDD đầy đủ.
