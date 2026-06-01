# TAXPRO Website - Header/Footer Fragment Structure

## Cấu trúc dùng chung

- `fragments/header.html`: chứa header/menu dùng chung cho tất cả trang.
- `fragments/footer.html`: chứa footer dùng chung cho tất cả trang.
- `script.js`: tải fragment và xử lý menu, dropdown, active menu.

## Cách sửa menu/header

Chỉ cần sửa file:

```text
fragments/header.html
```

Tất cả trang sẽ tự dùng lại header này khi chạy bằng Live Server hoặc hosting.

## Cách sửa footer

Chỉ cần sửa file:

```text
fragments/footer.html
```

## Lưu ý

Cơ chế `fetch()` cần chạy qua server như VS Code Live Server, XAMPP, hoặc hosting thật. Không nên mở trực tiếp file bằng `file://`.
