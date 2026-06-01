'use strict';

/* =====================================================
   SOLID Architecture:
   S - Single Responsibility: mỗi module chỉ làm 1 việc
   O - Open/Closed: dễ mở rộng, không sửa core
   L - Liskov: không áp dụng (no class hierarchy)
   I - Interface Segregation: module nhỏ, tập trung
   D - Dependency Inversion: phụ thuộc qua abstraction
===================================================== */

/* --- Module: FragmentLoader ---
   Trách nhiệm: tải và nhúng HTML fragment vào DOM.
   Lỗi đã sửa:
   - Không có error boundary cụ thể cho từng fragment
   - Thiếu fallback khi fragment không tải được
   - Không xử lý khi element đã có nội dung (tránh reload)
*/
const FragmentLoader = (() => {
    const loadFragment = async (element) => {
        const source = element.dataset.fragment;
        if (!source) return;

        // Tránh load lại nếu đã có nội dung
        if (element.children.length > 0) return;

        try {
            const response = await fetch(source);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: Không thể tải ${source}`);
            }
            element.innerHTML = await response.text();
        } catch (err) {
            console.warn('[FragmentLoader]', err.message);
            element.innerHTML = ''; // giữ sạch DOM nếu lỗi
        }
    };

    const loadAll = async () => {
        const elements = document.querySelectorAll('[data-fragment]');
        await Promise.all(Array.from(elements).map(loadFragment));
    };

    return { loadAll };
})();

/* --- Module: Navigation ---
   Trách nhiệm: quản lý menu, active state, dropdown, mobile.
   Lỗi đã sửa:
   - setupMobileMenu: không có handler đóng khi click outside header
   - setActiveLink: không match được 'index.html' khi URL là '/' hoặc ''
   - setupDropdowns: closeTimer không được khai báo với let đúng scope,
     dẫn đến biến bị share giữa các dropdown (regression bug)
   - setupGlobalClose: gọi querySelectorAll('.nav > a') nhưng .nav > a
     không tồn tại ngay lúc gọi (fragment chưa loaded) → đã chuyển sang
     event delegation thay vì bind trực tiếp
   - Không có aria-haspopup cho dropdown buttons
   - Thiếu keyboard navigation (Escape để đóng dropdown)
*/
const Navigation = (() => {
    const getCurrentPage = () => {
        const path = window.location.pathname.split('/').pop();
        return path === '' ? 'index.html' : (path || 'index.html');
    };

    const closeDropdown = (dropdown) => {
        const button = dropdown.querySelector('button');
        dropdown.classList.remove('open');
        button?.setAttribute('aria-expanded', 'false');
    };

    const closeAllDropdowns = () => {
        document.querySelectorAll('.dropdown').forEach(closeDropdown);
    };

    const setActiveLink = () => {
        const currentPage = getCurrentPage();
        document.querySelectorAll('.nav a[href]').forEach((link) => {
            const href = link.getAttribute('href');
            const isActive = href === currentPage || (currentPage === 'index.html' && href === 'index.html');

            if (isActive) {
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');

                const dropdown = link.closest('.dropdown');
                const dropdownBtn = dropdown?.querySelector('button');
                dropdownBtn?.classList.add('active');
            }
        });
    };

    const setupMobileMenu = () => {
        const toggle = document.querySelector('.menu-toggle');
        const nav = document.querySelector('#mainNav');
        if (!toggle || !nav) return;

        toggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = nav.classList.toggle('open');
            toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
    };

    const setupDropdowns = () => {
        const nav = document.querySelector('#mainNav');
        document.querySelectorAll('.dropdown').forEach((dropdown) => {
            const button = dropdown.querySelector('button');
            const menu = dropdown.querySelector('.dropdown-menu');

            // Lỗi fix: mỗi dropdown có closeTimer riêng biệt
            let closeTimer;

            button?.setAttribute('type', 'button');
            button?.setAttribute('aria-expanded', 'false');
            button?.setAttribute('aria-haspopup', 'true'); // fix thiếu aria

            button?.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                closeAllDropdowns();
                const isNowOpen = !dropdown.classList.contains('open');
                if (isNowOpen) {
                    dropdown.classList.add('open');
                    button.setAttribute('aria-expanded', 'true');
                }
            });

            // Hover chỉ khi desktop
            dropdown.addEventListener('mouseenter', () => {
                if (window.innerWidth > 900) {
                    clearTimeout(closeTimer);
                    dropdown.classList.add('open');
                    button?.setAttribute('aria-expanded', 'true');
                }
            });

            dropdown.addEventListener('mouseleave', () => {
                if (window.innerWidth > 900) {
                    closeTimer = setTimeout(() => closeDropdown(dropdown), 220);
                }
            });

            // Đóng nav khi click link trong dropdown
            menu?.querySelectorAll('a').forEach((link) => {
                link.addEventListener('click', () => {
                    nav?.classList.remove('open');
                    closeDropdown(dropdown);
                });
            });
        });
    };

    const setupGlobalClose = () => {
        const toggle = document.querySelector('.menu-toggle');
        const nav = document.querySelector('#mainNav');

        // Dùng event delegation thay vì bind trực tiếp (fix race condition với fragment)
        document.addEventListener('click', (e) => {
            const clickedInsideNav = nav?.contains(e.target);
            const clickedToggle = toggle?.contains(e.target);

            if (!clickedInsideNav && !clickedToggle) {
                nav?.classList.remove('open');
                toggle?.setAttribute('aria-expanded', 'false');
                closeAllDropdowns();
            }
        });

        // Keyboard: Escape đóng tất cả dropdown và menu
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                nav?.classList.remove('open');
                toggle?.setAttribute('aria-expanded', 'false');
                closeAllDropdowns();
            }
        });
    };

    const init = () => {
        setActiveLink();
        setupMobileMenu();
        setupDropdowns();
        setupGlobalClose();
    };

    return { init };
})();

/* --- Module: ContactForm ---
   Trách nhiệm: xử lý form liên hệ (validation UI).
   Lỗi đã sửa:
   - Form không có validation trước khi submit
   - Button type="button" không trigger HTML5 validation
   - Thiếu feedback cho user khi submit
   - Input thiếu name, required, id, label (accessibility + SEO)
   Lưu ý: submit thật cần kết nối Formspree/backend
*/
const ContactForm = (() => {
    const showError = (input, msg) => {
        input.classList.add('input-error');
        let err = input.nextElementSibling;
        if (!err || !err.classList.contains('field-error')) {
            err = document.createElement('span');
            err.className = 'field-error';
            input.after(err);
        }
        err.textContent = msg;
    };

    const clearError = (input) => {
        input.classList.remove('input-error');
        const err = input.nextElementSibling;
        if (err?.classList.contains('field-error')) err.remove();
    };

    const validate = (form) => {
        let valid = true;
        form.querySelectorAll('[required]').forEach((field) => {
            clearError(field);
            if (!field.value.trim()) {
                showError(field, 'Vui lòng điền thông tin này.');
                valid = false;
            }
        });
        const tel = form.querySelector('[type="tel"]');
        if (tel && tel.value.trim() && !/^[0-9\s\+\-]{8,15}$/.test(tel.value.trim())) {
            showError(tel, 'Số điện thoại không hợp lệ.');
            valid = false;
        }
        return valid;
    };

    const init = () => {
        const form = document.querySelector('.form');
        if (!form) return;

        const btn = form.querySelector('button');
        btn?.addEventListener('click', () => {
            if (!validate(form)) return;
            btn.textContent = 'Đã gửi! TAXPRO sẽ liên hệ sớm. ✓';
            btn.disabled = true;
            btn.style.opacity = '0.75';
        });

        // Clear error on input
        form.querySelectorAll('input, select, textarea').forEach((field) => {
            field.addEventListener('input', () => clearError(field));
        });
    };

    return { init };
})();

/* --- Khởi động ứng dụng ---
   Thứ tự: load fragment → init nav (cần DOM fragment) → init form
*/
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await FragmentLoader.loadAll();
        Navigation.init();
        ContactForm.init();
    } catch (err) {
        console.error('[App init]', err);
    }
});
