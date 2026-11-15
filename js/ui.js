/* ==========================================================================
   SmartFreight — reusable UI components (modal, confirm, data table, etc.)
   ========================================================================== */
(function (SF) {
  'use strict';

  SF.basePath = () => window.SF_BASE || '';

  /* ------------------------------- Modal ---------------------------------- */
  let openModals = 0;
  const modalStack = [];

  function closeTopModal() {
    const top = modalStack[modalStack.length - 1];
    if (top) top.close();
  }

  SF.modal = function (opts) {
    const o = Object.assign({ title: '', subtitle: '', body: '', footer: '', wide: false, narrow: false, persistent: false, onClose: null }, opts || {});
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="modal ${o.wide ? 'wide' : ''} ${o.narrow ? 'narrow' : ''}" tabindex="-1">
        <div class="modal-head">
          <div>
            <h3 id="modalTitle">${SF.escapeHtml(o.title)}</h3>
            ${o.subtitle ? `<p>${SF.escapeHtml(o.subtitle)}</p>` : ''}
          </div>
          <button type="button" class="modal-close" aria-label="Close dialog">${SF.icon('x')}</button>
        </div>
        <div class="modal-body">${o.body}</div>
        ${o.footer ? `<div class="modal-foot">${o.footer}</div>` : ''}
      </div>`;
    backdrop.querySelector('.modal').setAttribute('aria-labelledby', 'modalTitle');
    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';
    openModals++;

    let closed = false;
    const close = (result) => {
      if (closed) return;
      closed = true;
      openModals = Math.max(0, openModals - 1);
      if (!openModals) document.body.style.overflow = '';
      backdrop.remove();
      const idx = modalStack.findIndex((m) => m.close === close);
      if (idx > -1) modalStack.splice(idx, 1);
      if (typeof o.onClose === 'function') o.onClose(result);
    };
    const api = { close, el: backdrop, bodyEl: backdrop.querySelector('.modal-body') };
    modalStack.push(api);

    const closeBtn = backdrop.querySelector('.modal-close');
    closeBtn.addEventListener('click', () => close(false));
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop && !o.persistent) close(false);
    });
    const onKey = (e) => {
      if (e.key === 'Escape' && !o.persistent && modalStack[modalStack.length - 1] === api) {
        close(false);
      }
    };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('remove', () => document.removeEventListener('keydown', onKey));

    setTimeout(() => {
      const focusable = backdrop.querySelector('input, select, textarea, button.btn, .modal-close');
      if (focusable) focusable.focus({ preventScroll: true });
    }, 40);
    SF.icons();
    if (typeof o.onMount === 'function') o.onMount(api);
    return api;
  };

  SF.confirm = function (opts) {
    const o = Object.assign({
      title: 'Confirm action', message: 'Are you sure you want to continue?',
      confirmText: 'Confirm', cancelText: 'Cancel', danger: false, icon: 'help-circle', note: ''
    }, opts || {});
    return new Promise((resolve) => {
      let settled = false;
      const modal = SF.modal({
        title: o.title,
        narrow: true,
        body: `
          <div class="confirm-body">
            <div class="modal-icon ${o.danger ? 'danger' : ''}">${SF.icon(o.icon)}</div>
            <p>${o.message}</p>
            ${o.note ? `<p class="small mt-12">${o.note}</p>` : ''}
          </div>`,
        footer: `
          <button type="button" class="btn btn-secondary" data-cancel>${SF.escapeHtml(o.cancelText)}</button>
          <button type="button" class="btn ${o.danger ? 'btn-danger' : ''}" data-confirm>${SF.escapeHtml(o.confirmText)}</button>`,
        onClose: () => { if (!settled) { settled = true; resolve(false); } }
      });
      modal.el.querySelector('[data-cancel]').addEventListener('click', () => { settled = true; modal.close(); resolve(false); });
      modal.el.querySelector('[data-confirm]').addEventListener('click', () => { settled = true; modal.close(); resolve(true); });
      setTimeout(() => modal.el.querySelector('[data-confirm]')?.focus({ preventScroll: true }), 60);
    });
  };

  SF.copy = async function (text, label) {
    const ok = await SF.copyToClipboard(text);
    SF.toast(ok ? 'Copied' : 'Copy failed', ok ? `${label || 'Value'} copied to clipboard: ${text}` : 'Clipboard access is blocked on this computer.', ok ? 'success' : 'error');
    return ok;
  };

  /* ------------------------------ Form validation ------------------------- */
  const RULE_MESSAGES = {
    required: 'This field is required.',
    email: 'Enter a valid email address (e.g. name@company.com).',
    phone: 'Enter a valid phone number with at least 8 digits.',
    number: 'Enter a valid number.',
    positive: 'Enter a number greater than zero.',
    date: 'Select a valid date.',
    future: 'Pickup date cannot be in the past.',
    min: 'This value is too short.',
    max: 'This value is too long.'
  };

  SF.validateForm = function (formEl, extraCheck) {
    if (!formEl) return { valid: false, data: {}, errors: [] };
    SF.clearErrors(formEl);
    let firstInvalid = null;
    const errors = [];
    SF.$$('[data-validate]', formEl).forEach((input) => {
      const rules = String(input.getAttribute('data-validate') || '').split('|').filter(Boolean);
      const raw = input.type === 'checkbox' ? (input.checked ? 'on' : '') : String(input.value || '').trim();
      const group = input.closest('.field');
      let message = '';
      for (const rule of rules) {
        const [name, arg] = rule.split(':');
        if (name === 'required' && !raw) message = input.getAttribute('data-error') || RULE_MESSAGES.required;
        else if (name === 'email' && raw && !SF.emailOk(raw)) message = RULE_MESSAGES.email;
        else if (name === 'phone' && raw && !SF.phoneOk(raw)) message = RULE_MESSAGES.phone;
        else if (name === 'number' && raw && isNaN(Number(raw))) message = input.getAttribute('data-error') || RULE_MESSAGES.number;
        else if (name === 'positive' && raw && (!(Number(raw) > 0))) message = input.getAttribute('data-error') || RULE_MESSAGES.positive;
        else if (name === 'date' && raw && isNaN(new Date(raw).getTime())) message = RULE_MESSAGES.date;
        else if (name === 'future' && raw) {
          const today = new Date(); today.setHours(0, 0, 0, 0);
          if (new Date(raw + 'T00:00:00') < today) message = input.getAttribute('data-error') || RULE_MESSAGES.future;
        } else if (name === 'min' && raw && raw.length < Number(arg)) message = `${input.getAttribute('data-label') || 'This field'} needs at least ${arg} characters.`;
        else if (name === 'max' && raw && raw.length > Number(arg)) message = `${input.getAttribute('data-label') || 'This field'} must be under ${arg} characters.`;
        if (message) break;
      }
      if (message) {
        errors.push({ field: input.name || input.id, message });
        SF.fieldError(group, message);
        if (!firstInvalid) firstInvalid = input;
      }
    });
    if (typeof extraCheck === 'function') {
      const custom = extraCheck(formEl) || {};
      Object.keys(custom).forEach((id) => {
        const input = formEl.querySelector('[name="' + id + '"]') || document.getElementById(id);
        const group = input ? input.closest('.field') : null;
        if (group) {
          SF.fieldError(group, custom[id]);
          errors.push({ field: id, message: custom[id] });
          if (!firstInvalid) firstInvalid = input;
        }
      });
    }
    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.closest('.field').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return { valid: errors.length === 0, data: SF.formData(formEl), errors };
  };

  /* ------------------------------ Data table ----------------------------- */
  SF.table = function (options) {
    const o = Object.assign({
      columns: [], rows: [], search: null, filters: [], pageSize: 8,
      empty: { icon: 'inbox', title: 'No records found', text: 'Try adjusting your search or filters.' },
      toolbarExtra: '', onRowClick: null, rowKey: 'id', className: '', pageSizes: null
    }, options || {});
    const mount = typeof o.mount === 'string' ? document.querySelector(o.mount) : o.mount;
    if (!mount) return null;
    const state = { search: '', filters: {}, sortKey: null, sortDir: 'asc', page: 1 };
    const filterDefs = o.filters.map((f) => Object.assign({ key: f.key || f.label }, f));

    mount.innerHTML = `
      <div class="toolbar">
        ${o.search ? `<label class="search-box" aria-label="${SF.attr(o.search.placeholder || 'Search')}">
          ${SF.icon('search')}
          <input type="search" placeholder="${SF.attr(o.search.placeholder || 'Search…')}" data-table-search>
        </label>` : ''}
        ${filterDefs.map((f, i) => `
          <select class="select" data-table-filter="${i}" aria-label="${SF.attr(f.label)}">
            ${f.options.map((opt) => `<option value="${SF.attr(opt.value)}">${SF.escapeHtml(opt.label)}</option>`).join('')}
          </select>`).join('')}
        <div class="spacer"></div>
        ${o.toolbarExtra}
        <span class="filter-count" data-count></span>
      </div>
      <div class="table-wrap">
        <table class="data ${o.className}">
          <thead><tr>${o.columns.map((c, i) => `
            <th class="${c.sortable ? 'sortable' : ''} ${c.align === 'right' ? 'text-right' : ''}" ${c.sortable ? `data-sort="${i}"` : ''} style="${c.width ? 'width:' + c.width : ''}">
              ${SF.escapeHtml(c.label)} ${c.sortable ? '<span class="sort-arrow">↕</span>' : ''}
            </th>`).join('')}
          </tr></thead>
          <tbody data-tbody></tbody>
        </table>
      </div>
      <div class="table-pager" data-pager hidden></div>`;

    const searchInput = mount.querySelector('[data-table-search]');
    const tbody = mount.querySelector('[data-tbody]');
    const pager = mount.querySelector('[data-pager]');
    const countEl = mount.querySelector('[data-count]');

    function filtered() {
      let rows = o.rows.slice();
      if (state.search && o.search) {
        const fields = o.search.fields || o.columns.map((c) => c.key).filter(Boolean);
        const get = (row, key) => (typeof key === 'function' ? key(row) : row[key]);
        const term = state.search.toLowerCase();
        rows = rows.filter((row) =>
          fields.some((f) => {
            const val = get(row, f);
            return val != null && String(val).toLowerCase().includes(term);
          })
        );
      }
      filterDefs.forEach((f, i) => {
        const value = state.filters[i];
        if (value) rows = rows.filter((row) => (f.apply ? f.apply(row, value) : String(row[f.key]) === value));
      });
      if (state.sortKey != null) {
        const col = o.columns[state.sortKey];
        const get = col.sortValue || ((row) => (col.sortField ? row[col.sortField] : row[col.key]));
        rows.sort((a, b) => {
          const A = get(a), B = get(b);
          const na = A == null || A === '' ? null : A;
          const nb = B == null || B === '' ? null : B;
          if (na == null && nb == null) return 0;
          if (na == null) return 1;
          if (nb == null) return -1;
          if (typeof na === 'number' && typeof nb === 'number') return state.sortDir === 'asc' ? na - nb : nb - na;
          const cmp = String(na).localeCompare(String(nb), undefined, { numeric: true });
          return state.sortDir === 'asc' ? cmp : -cmp;
        });
      }
      return rows;
    }

    function renderRows() {
      const rows = filtered();
      const total = rows.length;
      const pages = Math.max(1, Math.ceil(total / o.pageSize));
      if (state.page > pages) state.page = pages;
      const start = (state.page - 1) * o.pageSize;
      const slice = rows.slice(start, start + o.pageSize);
      if (!total) {
        tbody.innerHTML = `<tr><td colspan="${o.columns.length}">${SF.emptyState(o.empty)}</td></tr>`;
      } else {
        tbody.innerHTML = slice.map((row, idx) => `
          <tr data-row="${start + idx}" ${o.onRowClick ? 'style="cursor:pointer" tabindex="0"' : ''}>
            ${o.columns.map((c) => `<td class="${c.align === 'right' ? 'text-right' : ''}">${c.render ? c.render(row) : SF.escapeHtml(row[c.key])}</td>`).join('')}
          </tr>`).join('');
      }
      countEl.textContent = `${total} record${total === 1 ? '' : 's'}`;
      if (total > o.pageSize) {
        pager.hidden = false;
        pager.innerHTML = `
          <span>Showing ${start + 1}–${Math.min(start + o.pageSize, total)} of ${total}</span>
          <div class="pager-btns">
            <button type="button" class="btn btn-secondary btn-sm" data-page="prev" ${state.page === 1 ? 'disabled' : ''}>${SF.icon('chevron-left')} Prev</button>
            <span class="pagination">
              ${Array.from({ length: Math.min(pages, 5) }, (_, i) => {
                const pageNo = pages <= 5 ? i + 1 : Math.min(Math.max(1, state.page - 2), pages - 4) + i;
                return `<button type="button" class="${pageNo === state.page ? 'active' : ''}" data-page="${pageNo}">${pageNo}</button>`;
              }).join('')}
            </span>
            <button type="button" class="btn btn-secondary btn-sm" data-page="next" ${state.page === pages ? 'disabled' : ''}>Next ${SF.icon('chevron-right')}</button>
          </div>`;
      } else {
        pager.hidden = true;
      }
      if (o.onRowClick) {
        tbody.querySelectorAll('tr[data-row]').forEach((tr) => {
          const row = rows[Number(tr.getAttribute('data-row'))];
          const handler = (e) => {
            if (e && e.target.closest && e.target.closest('button, a, input, select, textarea')) return;
            o.onRowClick(row);
          };
          tr.addEventListener('click', handler);
          tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(); } });
        });
      }
      if (o.onRender) o.onRender(rows);
      SF.icons();
    }

    if (searchInput) {
      searchInput.addEventListener('input', SF.debounce(() => {
        state.search = searchInput.value.trim();
        state.page = 1;
        renderRows();
      }, 180));
    }
    mount.querySelectorAll('[data-table-filter]').forEach((sel) => {
      sel.addEventListener('change', () => {
        state.filters[Number(sel.getAttribute('data-table-filter'))] = sel.value;
        state.page = 1;
        renderRows();
      });
    });
    mount.querySelector('thead').addEventListener('click', (e) => {
      const th = e.target.closest('th[data-sort]');
      if (!th) return;
      const idx = Number(th.getAttribute('data-sort'));
      if (state.sortKey === idx) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else { state.sortKey = idx; state.sortDir = 'asc'; }
      mount.querySelectorAll('th[data-sort]').forEach((h) => h.classList.remove('sorted'));
      th.classList.add('sorted');
      th.querySelector('.sort-arrow').textContent = state.sortDir === 'asc' ? '↑' : '↓';
      renderRows();
    });
    if (pager) {
      pager.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-page]');
        if (!btn || btn.disabled) return;
        const val = btn.getAttribute('data-page');
        const pages = Math.max(1, Math.ceil(filtered().length / o.pageSize));
        if (val === 'prev') state.page = Math.max(1, state.page - 1);
        else if (val === 'next') state.page = Math.min(pages, state.page + 1);
        else state.page = Number(val);
        renderRows();
      });
    }
    renderRows();
    return {
      refresh(nextRows) {
        if (nextRows) o.rows = nextRows;
        state.page = 1;
        renderRows();
      },
      state,
      filtered
    };
  };

  /* ------------------------------ Small blocks ---------------------------- */
  SF.statCard = function ({ label, value, icon, tone, foot, feature, small }) {
    return `<div class="stat-card ${feature ? 'feature' : ''}">
      <div class="sc-top">
        <span class="sc-label">${SF.escapeHtml(label)}</span>
        <span class="sc-icon ${tone || ''}">${SF.icon(icon || 'activity')}</span>
      </div>
      <div class="sc-value">${value}${small ? ` <small>${SF.escapeHtml(small)}</small>` : ''}</div>
      ${foot ? `<div class="sc-foot">${foot}</div>` : ''}
    </div>`;
  };

  SF.detailItem = (label, value, extra) =>
    `<div class="detail-item"><span>${SF.escapeHtml(label)}</span><b class="${extra || ''}">${value == null || value === '' ? '—' : value}</b></div>`;

  SF.userName = (id) => {
    const u = SF.Store.find('users', id);
    return u ? (u.company || u.name) : 'Unknown';
  };
  SF.personName = (id) => {
    const u = SF.Store.find('users', id);
    return u ? u.name : 'Unknown';
  };

  SF.tabs = function (root) {
    const scope = root || document;
    SF.$$('[data-tabs]', scope).forEach((group) => {
      if (group.dataset.tabsBound) return;
      group.dataset.tabsBound = '1';
      const buttons = SF.$$('[data-tab]', group);
      const targetSel = group.getAttribute('data-tabs');
      const panels = SF.$$(targetSel);
      const activate = (key) => {
        buttons.forEach((b) => {
          const on = b.getAttribute('data-tab') === key;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', String(on));
        });
        panels.forEach((p) => { p.hidden = p.id !== key; });
        if (history.replaceState) {
          const url = new URL(location.href);
          if (key && key !== 'tab-1') url.searchParams.set('tab', key); else url.searchParams.delete('tab');
          history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      };
      buttons.forEach((b) => b.addEventListener('click', () => activate(b.getAttribute('data-tab'))));
      const requested = SF.param('tab');
      if (requested && buttons.some((b) => b.getAttribute('data-tab') === requested)) activate(requested);
    });
  };

  SF.sectionTitle = function (row) {
    return `<div class="section-row">
      <div><h2>${SF.escapeHtml(row.title)}</h2>${row.sub ? `<div class="sub">${row.sub}</div>` : ''}</div>
      ${row.action || ''}
    </div>`;
  };

  SF.progress = (pct) => `<div class="progress"><i style="width:${SF.clamp(pct, 0, 100)}%"></i></div>`;

  SF.roleHome = function (role) {
    return `${SF.basePath()}${role}/dashboard.html`;
  };
})(window.SF);
