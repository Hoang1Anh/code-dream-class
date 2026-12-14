# Kiến trúc Code Dream Class

```
 App học sinh (Electron)            QLTT backend (FastAPI)                 QLTT frontend (React)
 ─────────────────────────          ────────────────────────               ─────────────────────
 Kích hoạt  ── POST /kich_hoat ──▶  cdc_ma_kich_hoat, cdc_may, cdc_ho_so   Cấu hình: mã kích hoạt, PIN
 Vào lớp    ── POST /vao_lop  ───▶  cdc_phien_buoi, cdc_hoc_sinh_buoi      Lưới giám sát (poll 3 giây)
 Mỗi 10 giây── POST /nhip ──────▶   cdc_su_kien, cdc_viec_truc       ◀──   Dashboard trực (poll 10 giây)
            ◀── lệnh GV ─────────   cdc_lenh                         ◀──   Nhắc nhở / Mở IDE / Mở khoá
 Ra lớp     ── POST /ra_lop ─────▶  ghi cach_ra                            Chốt điểm danh -> diem_danh
```

Không dùng WebSocket: QLTT chạy 4 worker uvicorn, nên lệnh GV lưu ở bảng `cdc_lenh` và máy nhận ở lần gửi nhịp kế tiếp.

## Xác thực
- GV / admin: token QLTT sẵn có + quyền `cdc_giam_sat_xem`, `cdc_giam_sat_dieu_khien`, `cdc_truc_xem`, `cdc_cau_hinh`
  (migration gán cho nhóm Admin / NhanVien). GV chỉ xem được buổi mình dạy (`buoi_hoc.giao_vien_id` hoặc `giao_vien_buoi_hoc`).
- Máy học sinh: JWT `{"sub": cdc_ho_so.id, "loai": "cdc_ho_so"}` ký cùng `SECRET_KEY`, hạn 90 ngày. Token này không dùng được
  cho API nhân viên (không có user tương ứng) và ngược lại.

## API app học sinh — `/api/cdc/thiet_bi`
| | |
|---|---|
| `POST /kich_hoat` | mã học viên + mã kích hoạt (10 ký tự, dùng 1 lần) → `may_id`, `khoa_khan_cap`, `token`, hồ sơ |
| `POST /ma_lop` | bước 1 vào bằng mã lớp → tên lớp, `can_duyet` |
| `POST /vao_bang_ma_lop` | em không có Mã HV: mã lớp + họ tên + ngày sinh (bắt buộc) + `da_hoc` (đã học → dùng lại hồ sơ, chưa → tạo mới; kèm lớp, trường, SĐT PH) → token + `xin_vao` |
| `POST /xin_vao_lop` | em đã đăng nhập xin vào thêm lớp bằng mã → `thanh_vien` / `cho_duyet` |
| `POST /dang_xuat` | thu hồi token của hồ sơ đang gọi (app gửi qua hàng đợi bù nếu mất mạng) |
| `POST /gia_han` | còn < 60 ngày ghi nhớ và em còn lớp → token mới, ghi nhớ thêm 90 ngày (app chạy ngầm gọi mỗi ngày) |
| `GET /buoi_hom_nay` | buổi kế tiếp hôm nay của học sinh, giờ mở lớp (`mo_lop_truoc_phut`) |
| `GET /lich_hoc` | thời khoá biểu: buổi đã học (kèm kết quả: điểm danh QLTT, không có thì theo CDC), đang và sắp học |
| `POST /vao_lop` | → mã Meet (vd `K7`), tên gõ trên Meet, chính sách, băm mã thoát, giờ tự mở / mở offline |
| `POST /nhip` | sự kiện mới hoặc gửi bù sau mất mạng → lệnh GV, `mo_khoa` |
| `POST /ra_lop` | `ma_thoat` / `khan_cap` / `het_gio` / `offline` |
| `POST /phu_huynh/lich_su` | PIN 6 số (sai 5 lần khoá 5 phút) → lịch sử 90 ngày |

Vào lớp: app trong `app_dong_khi_vao` (chính sách chưa đặt = danh sách mặc định) và app bị chặn đang mở sẵn bị tắt,
không tính vi phạm; sau đó mới giám sát.

Loại sự kiện vi phạm: `mo_app_cam`, `mo_web_cam`, `usb`, `ide_ngoai_thu_muc`, `can_thiep`.

Sự kiện Meet (app đọc DOM Meet trong webview 5 giây/lần, đổi trạng thái sau 2 lần đọc giống nhau):
`cho_meet` (phòng chờ), `vao_meet`, `roi_meet` (chỉ sau khi đã vào), `sai_ten_meet` (tên gõ thiếu mã Meet).
Backend lưu trên `cdc_hoc_sinh_buoi`: `meet_trang_thai`, `meet_vao_dau_luc`, `meet_tu_luc`, `meet_giay`
(migration `0020_cdc_meet_lich_hoc`).

Lệnh GV: `nhac_nho` (một em), `thong_bao_lop` (`POST /api/cdc/buoi/{id}/thong_bao_lop` — mọi em đang trong lớp),
`mo_lai_ide`, `mo_khoa`.

## Điểm danh gợi ý
Mốc = lần vào Meet đầu tiên; app không đọc được Meet (`meet_trang_thai` rỗng) thì mốc = giờ vào CDC.
Đúng giờ (≤ 2′) → có mặt, muộn → đi muộn. Vào CDC nhưng app thấy chưa từng vào Meet → vắng.
Không qua CDC nhưng có tên trong danh sách Meet dán tay → có mặt.

## Một học sinh mỗi máy
- Máy chỉ giữ token của lần đăng nhập cuối (`may.dat` có tối đa 1 hồ sơ). Đăng nhập em khác: server thu hồi
  `cdc_ho_so` cũ của máy đó, app gửi `/dang_xuat` cho token cũ và xoá lịch, lời nhắc của em cũ.
- Bản app cũ lưu nhiều hồ sơ: lần khởi động đầu tiên giữ em đang học dở (nếu có) hoặc em đăng nhập gần nhất,
  token các em còn lại được gửi `/dang_xuat`.
- Server trả 401 (gỡ máy, hết hạn, em khác đăng nhập) ngoài giờ học → app xoá hồ sơ, về màn đăng nhập.

## Xin vào lớp bằng mã lớp
- Lớp là lớp trung tâm bình thường (trung tâm tạo, có mã vào lớp ngay khi tạo). `thong_tin_lop.che_do_vao_lop`:
  `duyet` (mặc định, GV duyệt) hoặc `tu_do` (vào luôn). Yêu cầu lưu ở `cdc_yeu_cau_vao_lop` (`cho` / `dong_y` / `tu_choi`).
- Học viên ngoài trung tâm (`la_hoc_sinh_ngoai`): không Mã HV, không tài khoản. Vào app bằng họ tên + ngày sinh + mã lớp,
  trả lời "đã học chưa": rồi → tìm hồ sơ cũ theo họ tên (đúng dấu, không phân biệt hoa thường) + ngày sinh trên mọi lớp;
  chưa → hồ sơ mới. Máy nhớ 90 ngày như học viên trung tâm. Không hiện ở danh sách học viên / học bạ / dashboard trung tâm.
- Học viên trung tâm: Mã HV + mã lớp chỉ đăng nhập được lớp đã có tên; xin vào lớp khác thì đăng nhập (mật khẩu)
  rồi bấm "Xin vào lớp" (mã lớp ai cũng có thể biết, không cho lấy Mã HV bạn khác để đăng nhập thay).
- "Lớp của tôi" (`/qltt/lop-cua-toi`, API `/api/cdc/lop_cua_toi`): lớp GV dạy (GV chính buổi hoặc `giao_vien_buoi_hoc`);
  trung tâm (`cdc_truc_xem`) thấy thêm lớp có em chờ duyệt. Duyệt / từ chối, đổi chế độ, mã lớp, học viên, lịch sử
  học từng em (GV: trong lớp đó; trung tâm: mọi lớp), Excel. GV ngoài trung tâm (nhóm `GiaoVienNgoai`) chỉ gọi được
  `/api/cdc/lop_cua_toi` + `/api/cdc/buoi`.

## Tab trang web trong giờ học
- `vao_lop` trả `trang`: Meet (`thong_tin_lop.link_meet`), OJ (`thong_tin_lop.link_oj`, mặc định oj.codedream.edu.vn) — hai
  link bắt buộc ở form lớp — rồi `cdc_chinh_sach.trang_mac_dinh` ([{ten, url}], tối đa 10). Tên miền của các trang này
  tự thêm vào `web_cho_phep`. Mỗi tab có nút ↺ về trang đầu.
- Google Meet: không cần tài khoản. App tự bấm "Continue as guest" và điền tên đúng (`ten_tren_meet`), em chỉ bấm
  "Join now" / "Ask to join" (app không tự tham gia). Đăng nhập Google trong app nhúng bị Google chặn.
  Họp do tài khoản Google Workspace for Education tạo: mặc định chặn người chưa đăng nhập — quản trị phải mở trong
  Admin console (Google Meet → Meet safety settings → Access).

## Bảo mật
- Kích hoạt thêm hồ sơ vào máy đã có (`may_id`) phải kèm `khoa_may` (khoá khẩn cấp máy đang giữ); sai thì tạo máy mới.
- `ra_lop` với `het_gio` / `offline`: server tự kiểm theo giờ của mình; báo sớm → `cach_ra = bat_thuong`, ghi vi phạm
  `can_thiep`, việc trực và ô đỏ trên lưới.
- Log kiểm toán (`LichSuHeThong`) che mã kích hoạt, PIN, mã thoát/khẩn cấp, khoá máy, SĐT phụ huynh; không ghi `/nhip`.
- Chỉ tin `X-Real-IP` khi request đến từ IP nội bộ (nginx/docker).
- App: bản cài dùng `config.prod.json` (https bắt buộc, trừ localhost), bỏ qua `--khong-khoa`; cửa sổ app không điều
  hướng ra trang ngoài, preload chạy sandbox; webview không có preload, không node.

## Mã
- **Mã kích hoạt**: 10 ký tự trong `BANG_CHU` (~50 bit), băm HMAC-SHA256 có salt (không dùng pbkdf2: endpoint không
  cần đăng nhập, băm chậm thành chỗ làm quá tải server). Sai 5 lần trên một học sinh → mọi mã đang hiệu lực bị huỷ
  (`cdc_ma_kich_hoat.so_lan_sai`, migration `0021`). Mỗi worker chặn IP sai quá 20 lần / 10 phút (đọc `X-Real-IP`).
  Nginx trước API nên chặn thêm:
  ```nginx
  limit_req_zone $binary_remote_addr zone=cdc_kich_hoat:10m rate=10r/m;
  location = /api/cdc/thiet_bi/kich_hoat { limit_req zone=cdc_kich_hoat burst=20 nodelay; proxy_set_header X-Real-IP $remote_addr; proxy_pass ...; }
  ```
- **PIN phụ huynh**: 6 số, pbkdf2, sai 5 lần khoá 5 phút; chỉ để xem lịch sử trên app của con. Tóm tắt từng buổi
  (giờ vào, phút trong Meet, vi phạm, tự mở khoá) tự thêm vào tin nhận xét Zalo (`GuiNhanXetPH._giam_sat_cdc`).
- **Mã thoát**: 10 ký tự trong `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, máy nhận `sha256("{salt}:{ma}")`.
- **Mã khẩn cấp**: `HMAC-SHA256(khoa_khan_cap, "{may_id}:{floor(unix/21600)}")`, 10 byte đầu `% 32`; nhận cửa sổ hiện tại và trước đó.
- Hai bên cài đặt ở `backend/app/crud/CdcMa.py` và `student-app/src/main/maBaoMat.ts` — đổi một bên phải đổi bên kia.

## Trạng thái học sinh trên lưới
`xong` (đã ra) → `chua` (chưa vào) → `mat` (không có nhịp > 45 giây) → `vp` (vi phạm trong 10 phút gần nhất) → `ide` → `hoc`.

## Việc trực (sinh khi mở Dashboard trực)
`chua` sau 10′ → `vang` sau 30′ (giữ trạng thái báo), `muon` (> 2′), `vp`, `mat` (> 3′), `ngoai` (có trên Meet nhưng không qua CDC),
`meet` (vào CDC > 5′ mà vẫn ở phòng chờ Meet),
`offline` (tự mở khoá / mã khẩn cấp), `chot` (buổi xong 15′ chưa có điểm danh). Xem SĐT phụ huynh ghi `cdc_nhat_ky_xem_sdt`.
Em tự mở khoá (mã khẩn cấp / offline) → `canh_bao_do` trên lưới: ô đỏ, xếp đầu, kêu hai tiếng; mã khẩn cấp dùng khi
máy vẫn gửi nhịp (≤ 60 giây trước) ghi rõ “khi máy vẫn có mạng”. Khoá khẩn cấp nằm trên máy em nên không giữ bí mật
tuyệt đối được: nghi ngờ thì Gỡ máy và kích hoạt lại để đổi khoá.
Sự kiện chi tiết xoá sau 14 ngày; tóm tắt vi phạm trên `cdc_hoc_sinh_buoi` giữ lâu dài cho phụ huynh.
