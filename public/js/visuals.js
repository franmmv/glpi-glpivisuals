(() => {
    'use strict';

    const routes = {
        'ticket': 'tickets', 'computer': 'computers', 'phone': 'phones', 'user': 'users', 'account': 'accounts',
    };
    const route = location.pathname.match(/\/front\/(ticket|computer|phone|user|account)(\.form)?\.php$/);
    if (!route || (route[1] === 'account' && !/\/(plugins|marketplace)\/accounts\//.test(location.pathname))) {
        return;
    }

    const kind = routes[route[1]];
    const root = () => CFG_GLPI.root_doc + '/plugins/glpivisuals/list/' + kind;
    const key = 'glpivisuals:' + location.pathname;
    let preferences = {};
    try {
        preferences = JSON.parse(localStorage.getItem(key)) || {};
    } catch {
        // Browser storage is optional.
    }
    const savePreferences = () => {
        try {
            localStorage.setItem(key, JSON.stringify(preferences));
        } catch {
            // Keep the current view usable with browser storage disabled.
        }
    };

    function element(tag, text, className) {
        const node = document.createElement(tag);
        node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function button(text) {
        const node = element('button', text, 'btn btn-sm btn-ghost-secondary');
        node.type = 'button';
        return node;
    }

    function iconButton(label, path, className) {
        const node = element('button', '', 'btn btn-sm btn-icon ' + className);
        node.type = 'button';
        node.title = label;
        node.setAttribute('aria-label', label);
        node.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';
        node.querySelector('path').setAttribute('d', path);
        return node;
    }

    function showToast(message, tone = 'info') {
        if (!message) return;
        let stack = document.querySelector('.glpivisuals-toast-stack');
        if (!stack) {
            stack = element('div', '', 'glpivisuals-toast-stack');
            document.body.append(stack);
        }
        const icons = {
            success: 'M5 13l4 4L19 7',
            error: 'M12 8v4m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
            info: 'M12 11v5m0-8h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
        };
        const kindTone = Object.hasOwn(icons, tone) ? tone : 'info';
        const toast = element('div', '', 'glpivisuals-toast glpivisuals-toast-' + kindTone);
        toast.setAttribute('role', kindTone === 'error' ? 'alert' : 'status');
        toast.setAttribute('aria-live', kindTone === 'error' ? 'assertive' : 'polite');
        const icon = element('span', '', 'glpivisuals-toast-icon');
        icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';
        icon.querySelector('path').setAttribute('d', icons[kindTone]);
        const text = element('span', message, 'glpivisuals-toast-text');
        const close = iconButton('Cerrar notificación', 'M6 6l12 12M18 6 6 18', 'glpivisuals-toast-close');
        let timer;
        let closed = false;
        const dismiss = () => {
            if (closed) return;
            closed = true;
            clearTimeout(timer);
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 200);
        };
        const delay = kindTone === 'error' ? 5500 : 3500;
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(dismiss, delay);
        };
        close.addEventListener('click', dismiss);
        toast.addEventListener('mouseenter', () => clearTimeout(timer));
        toast.addEventListener('mouseleave', schedule);
        toast.append(icon, text, close);
        stack.append(toast);
        requestAnimationFrame(() => toast.classList.add('is-visible'));
        schedule();
    }

    const compareText = (a, b) => a.localeCompare(b, document.documentElement.lang || undefined, {
        sensitivity: 'base', numeric: true,
    });

    function select(label) {
        const node = element('select', '', 'form-select form-select-sm');
        node.setAttribute('aria-label', label);
        return node;
    }

    function option(node, value, text) {
        const item = element('option', text);
        item.value = value;
        node.append(item);
        return item;
    }

    async function json(path, init) {
        const request = await fetch(root() + path, init);
        if (!request.headers.get('Content-Type')?.includes('application/json')) {
            throw new Error('GLPI no pudo completar la acción. Comprueba los permisos o vuelve a iniciar sesión.');
        }
        const data = await request.json();
        if (!request.ok) throw new Error(data.error || 'GLPI no pudo completar la acción.');
        return data;
    }

    function searchParams() {
        const query = new URLSearchParams(location.search);
        if (query.has('reset')) return new URLSearchParams();
        for (const param of [...query.keys()]) {
            if (!/^(criteria|metacriteria|sort|order)(\[|$)|^(is_deleted|nodefault)$/.test(param)) query.delete(param);
        }
        return query;
    }

    function renameFields(labels) {
        for (const field of document.querySelectorAll('main :is(input, select, textarea)[name]')) {
            const name = labels[field.name];
            if (!name) continue;
            for (const label of field.labels ?? []) {
                renameText(label, name);
            }
        }
    }

    function renameText(node, text) {
        const title = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
        if (title) title.textContent = text + ' ';
    }

    function applyComfort(card, active) {
        card.classList.toggle('glpivisuals-comfort', active);
        for (const row of card.querySelectorAll('table tbody tr')) {
            if (active && !row.hasAttribute('tabindex')) {
                row.tabIndex = 0;
                row.dataset.visualsFocus = '1';
            } else if (!active && row.dataset.visualsFocus) {
                row.removeAttribute('tabindex');
                delete row.dataset.visualsFocus;
            }
        }
    }

    function cellSegments(node) {
        const segments = [];
        let current = '';
        const flush = () => {
            const text = current.replace(/\s+/g, ' ').trim();
            if (text) segments.push(text);
            current = '';
        };
        const walk = (child) => {
            if (child.nodeType === Node.TEXT_NODE) {
                current += child.textContent;
                return;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) return;
            const tag = child.tagName;
            if (tag === 'BR' || tag === 'HR') {
                flush();
                return;
            }
            const block = tag === 'DIV' || tag === 'P' || tag === 'LI' || tag === 'TR';
            if (block) flush();
            for (const nested of child.childNodes) walk(nested);
            if (block) flush();
        };
        for (const child of node.childNodes) walk(child);
        flush();
        return segments;
    }

    function buildSvgIcon(label, style) {
        const badge = element('span', '', 'glpivisuals-type-icon ' + style.className);
        badge.title = label;
        badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';
        badge.querySelector('path').setAttribute('d', style.path);
        return badge;
    }

    function applyColumnIcons(container, columns, icons, active, options = {}) {
        const hasIcons = [...icons.values()].some((style) => style?.path);
        const enabled = active && hasIcons;
        const cells = [];
        const seen = new Set();
        const headers = [];
        const seenHeaders = new Set();
        const resultsContainers = container.matches?.('.glpivisuals-results')
            ? [container]
            : [...container.querySelectorAll('.glpivisuals-results')];
        for (const column of columns) {
            for (const header of container.querySelectorAll(`th[data-searchopt-id="${column}"]`)) {
                if (!seenHeaders.has(header)) {
                    seenHeaders.add(header);
                    headers.push(header);
                }
            }
            for (const cell of container.querySelectorAll(`td[data-searchopt-content-id="${column}"]`)) {
                if (!seen.has(cell)) {
                    seen.add(cell);
                    cells.push(cell);
                }
            }
            for (const results of resultsContainers) {
                for (const header of results.querySelectorAll(`th[data-column-width-key="${column}"]`)) {
                    if (!seenHeaders.has(header)) {
                        seenHeaders.add(header);
                        headers.push(header);
                    }
                    const table = header.closest('table');
                    for (const cell of table.querySelectorAll(':scope > tbody > tr > td:nth-child(' + (header.cellIndex + 1) + ')')) {
                        if (!seen.has(cell)) {
                            seen.add(cell);
                            cells.push(cell);
                        }
                    }
                }
            }
        }
        for (const header of headers) {
            header.classList.toggle('glpivisuals-icon-header', enabled);
        }
        for (const cell of cells) {
            cell.classList.toggle('glpivisuals-icon-cell', enabled);
            const value = cell.querySelector(':scope > .glpivisuals-cell-value') ?? cell;
            const existing = value.querySelector(':scope > [data-glpivisuals-icons]');
            if (existing) {
                if (!enabled) {
                    existing.replaceWith(...existing.firstElementChild.childNodes);
                    if (options.clearCellBackground) cell.classList.remove('glpivisuals-approval-cell');
                }
                continue;
            }
            if (!enabled) continue;
            const labels = options.multiValue
                ? cellSegments(value)
                : [value.textContent.replace(/\s+/g, ' ').trim()].filter(Boolean);
            if (!labels.length) continue;
            const styles = labels.map((label) => ({label, style: icons.get(label)}));
            if (!styles.every(({style}) => style?.path)) continue;

            const group = element('span', '', 'glpivisuals-icon-group');
            group.dataset.glpivisualsIcons = '1';
            const text = element('span', '', 'visually-hidden');
            text.append(...value.childNodes);
            group.append(text, ...styles.map(({label, style}) => buildSvgIcon(label, style)));
            value.append(group);
            if (options.clearCellBackground) cell.classList.add('glpivisuals-approval-cell');
        }
    }

    function applyTicketStatusLabels(container, statusLabels, active = true) {
        if (!statusLabels.size) return;
        const cells = [];
        const seen = new Set();
        const resultsContainers = container.matches?.('.glpivisuals-results')
            ? [container]
            : [...container.querySelectorAll('.glpivisuals-results')];
        for (const cell of container.querySelectorAll('td[data-searchopt-content-id="12"]')) {
            if (!seen.has(cell)) {
                seen.add(cell);
                cells.push(cell);
            }
        }
        for (const results of resultsContainers) {
            for (const header of results.querySelectorAll('th[data-column-width-key="12"]')) {
                const table = header.closest('table');
                for (const cell of table.querySelectorAll(':scope > tbody > tr > td:nth-child(' + (header.cellIndex + 1) + ')')) {
                    if (!seen.has(cell)) {
                        seen.add(cell);
                        cells.push(cell);
                    }
                }
            }
        }
        for (const cell of cells) {
            const value = cell.querySelector(':scope > .glpivisuals-cell-value') ?? cell;
            const host = value.querySelector(':scope > span.text-nowrap') ?? value;
            const icon = host.querySelector('i[title]');
            if (!active) {
                if (host.dataset.glpivisualsOriginalStatus !== undefined) {
                    const textNode = [...host.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
                    if (textNode) textNode.textContent = host.dataset.glpivisualsOriginalStatus;
                    delete host.dataset.glpivisualsOriginalStatus;
                }
                if (icon && icon.dataset.glpivisualsOriginalTitle !== undefined) {
                    icon.title = icon.dataset.glpivisualsOriginalTitle;
                    delete icon.dataset.glpivisualsOriginalTitle;
                }
                continue;
            }
            for (const child of host.childNodes) {
                if (child.nodeType !== Node.TEXT_NODE) continue;
                const clean = child.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
                if (!clean) continue;
                const replacement = statusLabels.get(clean);
                if (!replacement) continue;
                if (host.dataset.glpivisualsOriginalStatus === undefined) {
                    host.dataset.glpivisualsOriginalStatus = child.textContent;
                }
                const leading = /^[\s\u00a0]+/.exec(child.textContent)?.[0] ?? '';
                child.textContent = leading + replacement;
                if (icon) {
                    if (icon.dataset.glpivisualsOriginalTitle === undefined) {
                        icon.dataset.glpivisualsOriginalTitle = icon.title;
                    }
                    icon.title = replacement;
                }
            }
        }
    }

    function renameTicketStatusFormOptions(idLabels) {
        if (!idLabels.size) return;
        for (const field of document.querySelectorAll('main select[name="status"]')) {
            let changed = false;
            for (const opt of field.options) {
                const replacement = idLabels.get(String(opt.value));
                if (replacement && opt.textContent.trim() !== replacement) {
                    opt.textContent = replacement;
                    changed = true;
                }
            }
            if (changed && field.classList.contains('select2-hidden-accessible')) {
                $(field).trigger('change.select2');
            }
        }
    }

    function formatServiceLevelLabel(label) {
        const clean = label.replace(/\s+/g, ' ').trim();
        const isEs = /^es\b/i.test(document.documentElement.lang || 'es');
        if (clean === 'TTO') return isEs ? 'TTO (Tiempo de Respuesta)' : 'TTO (Time to Own)';
        if (clean === 'TTR') return isEs ? 'TTR (Tiempo de Resolución)' : 'TTR (Time to Resolve)';
        return clean;
    }

    function buildServiceLevelCard(labelText, valueEl, rowId) {
        const displayLabel = formatServiceLevelLabel(labelText);
        const card = element('div', '', 'glpivisuals-la-card');
        if (rowId) card.id = rowId;

        const header = element('div', '', 'glpivisuals-la-card-header');
        header.append(element('span', displayLabel, 'glpivisuals-la-label'));

        const actions = element('div', '', 'glpivisuals-la-actions');
        const assignBtn = valueEl.querySelector('button[id^="button_assign_la_"]');
        const trashBtn = valueEl.querySelector('i.ti-trash');
        if (assignBtn) {
            assignBtn.classList.add('glpivisuals-la-action');
            actions.append(assignBtn);
        }
        if (trashBtn) {
            trashBtn.classList.add('glpivisuals-la-action', 'glpivisuals-la-delete');
            actions.append(trashBtn);
        }
        if (actions.childElementCount) header.append(actions);
        card.append(header);

        const body = element('div', '', 'glpivisuals-la-card-body');
        const assignedWrap = valueEl.querySelector(':scope > div[id^="dropdown_assign_la_"]:not(.d-none)');
        if (assignedWrap) {
            const dueRow = element('div', '', 'glpivisuals-la-due');
            const badges = element('div', '', 'glpivisuals-la-badges');
            for (const child of [...assignedWrap.childNodes]) {
                if (child.nodeType === Node.TEXT_NODE) {
                    const text = child.textContent.replace(/\s+/g, ' ').trim();
                    if (text) dueRow.append(element('span', text, 'glpivisuals-la-date'));
                    child.remove();
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    if (child.matches('i[class*="ti-flag"]') || child.querySelector('i[class*="ti-flag"]')) {
                        if (child.matches('i[class*="ti-flag"]') && child.title === 'OLA') {
                            child.title = displayLabel;
                        }
                        dueRow.prepend(child);
                    } else if (child.matches('.level_name')) {
                        badges.append(child);
                    } else if (child.matches('span') && !child.classList.contains('visually-hidden') && !child.childElementCount) {
                        const text = child.textContent.replace(/\s+/g, ' ').trim();
                        if (text) dueRow.append(element('span', text, 'glpivisuals-la-date'));
                        child.remove();
                    }
                }
            }
            if (dueRow.childElementCount) body.append(dueRow);
            if (badges.childElementCount) body.append(badges);
            // Keep remaining hidden inputs or scripts intact without taking layout space.
            if (assignedWrap.childNodes.length) {
                assignedWrap.classList.add('d-none');
                body.append(assignedWrap);
            }
        } else {
            const editRow = element('div', '', 'glpivisuals-la-edit');
            const flagWrap = valueEl.querySelector(':scope > div:has(i[class*="ti-flag"])');
            const dateField = valueEl.querySelector(':scope > .la_datefield');
            if (flagWrap) {
                flagWrap.className = 'glpivisuals-la-flag';
                editRow.append(flagWrap);
            }
            if (dateField) editRow.append(dateField);
            if (editRow.childElementCount) body.append(editRow);
            while (valueEl.firstChild) body.append(valueEl.firstChild);
        }

        card.append(body);
        return card;
    }

    function redesignServiceLevels(hasOlas) {
        const container = document.getElementById('service-levels');
        if (!container || container.dataset.glpivisualsLaStyled === '1') return;
        const accordionBody = container.querySelector(':scope > .accordion-body') ?? container;
        const olaPlaceholder = accordionBody.querySelector('#ola_dropdown_placeholder');
        const olaGrid = olaPlaceholder?.closest('.d-grid');
        const slaGrid = [...accordionBody.querySelectorAll(':scope > .d-grid')].find((grid) => grid !== olaGrid);
        if (!olaGrid && !slaGrid) return;
        container.classList.add('glpivisuals-service-levels');
        container.dataset.glpivisualsLaStyled = '1';

        // Handle OLA section: hide completely if GLPI has no OLAs configured and ticket has none attached.
        const olaWrapper = olaGrid?.parentElement;
        if (olaGrid && olaWrapper) {
            const olaRows = [...olaGrid.querySelectorAll(':scope > [id^="ola_row_"]')];
            if (!hasOlas && !olaRows.length) {
                olaWrapper.classList.add('d-none');
                olaWrapper.dataset.glpivisualsHiddenOla = '1';
            } else {
                olaGrid.classList.add('glpivisuals-la-section');
                const olaHeading = olaGrid.firstElementChild;
                if (olaHeading) olaHeading.classList.add('glpivisuals-la-heading');
                for (const row of olaRows) {
                    const [labelEl, valueEl] = [...row.children];
                    if (!labelEl || !valueEl) continue;
                    const card = buildServiceLevelCard(labelEl.textContent.replace(/\s+/g, ' ').trim(), valueEl, row.id);
                    row.replaceWith(card);
                }
                const spacer = olaPlaceholder.previousElementSibling;
                if (spacer && !spacer.childElementCount && spacer.textContent.trim() === '') spacer.remove();
            }
        }

        // Redesign SLA grid into clean stacked cards.
        if (!slaGrid) return;
        slaGrid.classList.add('glpivisuals-la-section');
        const children = [...slaGrid.children];
        let index = 0;
        if (children[0] && children[0].style.gridColumn) {
            children[0].classList.add('glpivisuals-la-heading');
            index = 1;
        }
        const fragment = document.createDocumentFragment();
        while (index + 1 < children.length) {
            const labelEl = children[index];
            const valueEl = children[index + 1];
            index += 2;
            const labelText = labelEl.textContent.replace(/\s+/g, ' ').trim();
            fragment.append(buildServiceLevelCard(labelText, valueEl, ''));
            labelEl.remove();
            valueEl.remove();
        }
        slaGrid.append(fragment);
    }

    function syncGroups(results) {
        const visible = new Map([['', true]]);
        for (const row of results.querySelectorAll('tr[data-parent]')) {
            row.hidden = !visible.get(row.dataset.parent);
            const group = row.querySelector('[data-group]');
            if (group) {
                const expanded = group.getAttribute('aria-expanded') === 'true';
                visible.set(group.dataset.group, !row.hidden && expanded);
                group.firstElementChild.className = expanded ? 'ti ti-chevron-down' : 'ti ti-chevron-right';
            }
        }
    }

    const restoreColumnWidths = new WeakMap();
    const teardownColumnResize = new WeakMap();

    function disableColumnResize(table) {
        teardownColumnResize.get(table)?.();
    }

    function enableColumnResize(table) {
        if (restoreColumnWidths.has(table)) {
            restoreColumnWidths.get(table)();
            return;
        }
        const headers = [...(table?.tHead?.rows[0]?.cells ?? [])];
        if (!headers.length || !table.tHead.rows[0].getClientRects().length) return;
        const originalInlineWidths = headers.map((header) => header.style.width);
        const minimum = 48;
        const maximum = 2000;
        const occurrences = new Map();
        const keys = headers.map((header) => {
            const id = header.dataset.columnWidthKey ?? header.dataset.searchoptId;
            if (!id) return null;
            const occurrence = occurrences.get(id) ?? 0;
            occurrences.set(id, occurrence + 1);
            return occurrence ? id + ':' + occurrence : id;
        });
        const adjustable = keys.flatMap((id, index) => id === null ? [] : [index]);
        if (adjustable.length < 2) return;
        const measure = () => headers.map((header) => header.getBoundingClientRect().width);
        const apply = (widths) => {
            const total = widths.reduce((sum, width) => sum + width, 0);
            table.classList.add('glpivisuals-sized-table');
            headers.forEach((header, index) => {
                const percentage = widths[index] / total * 100;
                header.style.width = percentage + '%';
                header.querySelector('.glpivisuals-column-handle')?.setAttribute('aria-valuenow', Math.round(percentage));
            });
        };
        const resize = (widths, index, change) => {
            const others = adjustable.filter((column) => column !== index);
            const shrinkable = others.map((column) => Math.max(0, widths[column] - minimum));
            const room = shrinkable.reduce((total, width) => total + width, 0);
            const current = widths[index];
            const low = Math.min(current, minimum);
            const high = Math.min(current + room, Math.max(current, maximum));
            const next = Math.min(high, Math.max(low, current + change));
            const result = widths.slice();
            result[index] = next;
            others.forEach((column, offset) => {
                const share = room ? shrinkable[offset] / room : 1 / others.length;
                result[column] += (current - next) * share;
            });
            return result;
        };
        const persist = (widths) => {
            const saved = Object.fromEntries(adjustable.map((index) => [keys[index], widths[index]]));
            preferences.columnWidths = {...preferences.columnWidths, ...saved};
            savePreferences();
        };
        adjustable.forEach((index) => {
            const header = headers[index];
            const handle = element('span', '', 'glpivisuals-column-handle');
            handle.tabIndex = 0;
            handle.title = 'Ajustar ancho de ' + header.textContent.trim();
            handle.setAttribute('role', 'separator');
            handle.setAttribute('aria-orientation', 'vertical');
            handle.setAttribute('aria-label', handle.title);
            handle.setAttribute('aria-valuemin', 0);
            handle.setAttribute('aria-valuemax', 100);
            header.classList.add('glpivisuals-resizable-header');
            header.append(handle);

            const direction = getComputedStyle(header).direction === 'rtl' ? -1 : 1;
            handle.addEventListener('click', (event) => event.stopPropagation());
            handle.addEventListener('keydown', (event) => {
                if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                const widths = resize(measure(), index, (event.key === 'ArrowRight' ? 16 : -16) * direction);
                apply(widths);
                persist(widths);
            });
            let drag;
            handle.addEventListener('pointerdown', (event) => {
                if (event.button !== 0 || drag) return;
                event.preventDefault();
                event.stopPropagation();
                handle.setPointerCapture(event.pointerId);
                drag = {x: event.clientX, widths: measure()};
            });
            handle.addEventListener('pointermove', (event) => {
                if (!drag || !handle.hasPointerCapture(event.pointerId) || (event.clientX === drag.x && !drag.result)) return;
                drag.result = resize(drag.widths, index, (event.clientX - drag.x) * direction);
                apply(drag.result);
            });
            handle.addEventListener('lostpointercapture', () => {
                if (drag?.result) {
                    persist(drag.result);
                    table.dataset.glpivisualsJustResized = String(Date.now());
                }
                drag = null;
            });
        });
        const initial = measure();
        const total = initial.reduce((sum, width) => sum + width, 0);
        adjustable.forEach((index) => {
            const handle = headers[index].querySelector('.glpivisuals-column-handle');
            handle.setAttribute('aria-valuenow', Math.round(initial[index] / total * 100));
        });
        const restore = () => {
            if (!table.tHead.rows[0].getClientRects().length) return;
            const widths = keys.map((id, index) => {
                const width = id === null ? null : preferences.columnWidths?.[id];
                return Number.isFinite(width) && width > 0 ? width : initial[index];
            });
            if (widths.some((width, index) => widths[index] !== initial[index])) apply(widths);
        };
        restoreColumnWidths.set(table, restore);
        teardownColumnResize.set(table, () => {
            table.classList.remove('glpivisuals-sized-table');
            headers.forEach((header, index) => {
                header.classList.remove('glpivisuals-resizable-header');
                header.style.width = originalInlineWidths[index];
                header.querySelector('.glpivisuals-column-handle')?.remove();
            });
            restoreColumnWidths.delete(table);
            teardownColumnResize.delete(table);
        });
        restore();
    }

    async function editCell(control, reload, report) {
        const field = control.dataset.field;
        const path = '/edit/' + encodeURIComponent(control.dataset.edit);
        const cellValue = control.parentElement.querySelector('.glpivisuals-cell-value');
        control.disabled = true;
        try {
            const {fields} = await json(path + '?' + new URLSearchParams({field}));
            if (!control.isConnected) return;
            const setting = fields[field];
            if (!setting || (!setting.type && !Object.keys(setting.options ?? {}).length)) {
                report('Este campo de la fila no tiene valores editables con tus permisos.');
                return;
            }
            report('');
            const editor = element('span', '', 'glpivisuals-editor');
            const label = setting.label ?? control.title;
            const keepOrder = ['priority', 'urgency', 'impact', 'status'].includes(field);
            const options = Object.entries(setting.options ?? {});
            if (!keepOrder) {
                options.sort(([idA, nameA], [idB, nameB]) => {
                    if (idA === '0' || idB === '0') return idA === '0' ? -1 : 1;
                    const negA = Number(idA) < 0;
                    const negB = Number(idB) < 0;
                    if (negA !== negB) return negA ? -1 : 1;
                    return compareText(String(nameA), String(nameB));
                });
            }
            const value = setting.type ? document.createElement(setting.type === 'textarea' ? 'textarea' : 'input') : select(label);
            const save = iconButton('Guardar', 'M5 13l4 4L19 7', 'glpivisuals-editor-action glpivisuals-editor-save');
            const cancel = iconButton('Cancelar', 'M6 6l12 12M18 6 6 18', 'glpivisuals-editor-action glpivisuals-editor-cancel');
            if (setting.type) {
                if (setting.type === 'textarea') {
                    value.rows = 3;
                } else {
                    value.type = ['date', 'datetime-local'].includes(setting.type) ? setting.type : 'text';
                }
                value.className = 'form-control form-control-sm';
                value.setAttribute('aria-label', label);
                if (setting.max_length) value.maxLength = setting.max_length;
                if (setting.type === 'datetime-local') value.step = '1';
                if (setting.type === 'duration') value.placeholder = 'horas:minutos:segundos';
                value.value = setting.value ?? '';
            } else {
                const hasCurrent = Object.hasOwn(setting.options, setting.value);
                if (!hasCurrent) option(value, '', 'Selecciona un valor');
                for (const [id, name] of options) option(value, id, name);
                value.value = hasCurrent ? setting.value : '';
            }
            cancel.addEventListener('click', () => {
                if (cellValue) cellValue.hidden = false;
                editor.replaceWith(control);
                control.focus();
            });
            save.addEventListener('click', async () => {
                if (!setting.allow_empty && !value.value.trim()) return;
                save.disabled = true;
                cancel.disabled = true;
                try {
                    await json(path, {
                        method: 'POST', headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({field, value: value.value}),
                    });
                    await reload();
                    report('Cambio guardado.', 'success');
                } catch (error) {
                    report(error.message, 'error');
                } finally {
                    save.disabled = false;
                    cancel.disabled = false;
                }
            });
            value.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' || event.isComposing) return;
                if (setting.type === 'textarea' && event.shiftKey) return;
                event.preventDefault();
                save.click();
            });
            if (cellValue) cellValue.hidden = true;
            editor.append(value, save, cancel);
            control.replaceWith(editor);
            editor.firstElementChild.focus();
        } catch (error) {
            report(error.message, 'error');
        } finally {
            control.disabled = false;
        }
    }

    $(async function () {
        let settings;
        try {
            settings = await json('/state');
        } catch {
            return;
        }
        const modules = new Set(settings.modules);
        const canFollowUp = kind === 'tickets' && modules.has('stale');
        const typeColumn = kind === 'tickets' && modules.has('ticket_type_icons') ? 14
            : kind === 'computers' && modules.has('computer_type_icons') ? 4
            : kind === 'phones' && modules.has('phone_type_icons') ? 4 : null;
        const typeIconsPreference = kind === 'tickets' ? 'ticketTypeIcons'
            : kind === 'computers' ? 'computerTypeIcons' : 'phoneTypeIcons';
        const typeIcons = new Map();
        if (typeColumn === 14) {
            const requestLabel = settings.ticket_type_labels.request?.replace(/\s+/g, ' ').trim();
            const incidentLabel = settings.ticket_type_labels.incident?.replace(/\s+/g, ' ').trim();
            if (requestLabel) {
                typeIcons.set(requestLabel, {
                    path: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6m-6 4h6m-6 4h3',
                    className: 'glpivisuals-type-blue',
                });
            }
            if (incidentLabel) {
                typeIcons.set(incidentLabel, {
                    path: 'M12 3 2 20h20L12 3Zm0 6v4m0 3v.01',
                    className: 'glpivisuals-type-amber',
                });
            }
        } else if (typeColumn === 4) {
            const configuredIcons = kind === 'computers' ? settings.computer_type_icons : settings.phone_type_icons;
            for (const {label, path} of configuredIcons ?? []) {
                const name = label.replace(/\s+/g, ' ').trim();
                // The GLPI table renders a label, so only use assignments that agree for duplicate labels.
                if (typeIcons.has(name) && typeIcons.get(name)?.path !== path) typeIcons.set(name, null);
                else typeIcons.set(name, {path, className: 'glpivisuals-type-blue'});
            }
        }
        const approvalColumns = kind === 'tickets' && modules.has('ticket_approval_icons')
            ? (settings.ticket_approval_columns ?? []).filter((id) => Number.isInteger(id)) : [];
        const approvalIcons = new Map();
        if (approvalColumns.length) {
            const addApprovalIcon = (label, icon) => {
                const name = typeof label === 'string' ? label.replace(/\s+/g, ' ').trim() : '';
                if (name) approvalIcons.set(name, icon);
            };
            addApprovalIcon(settings.ticket_approval_labels?.accepted, {
                path: 'M5 13l4 4L19 7',
                className: 'glpivisuals-type-green',
            });
            addApprovalIcon(settings.ticket_approval_labels?.refused, {
                path: 'M6 6l12 12M18 6 6 18',
                className: 'glpivisuals-type-red',
            });
            addApprovalIcon(settings.ticket_approval_labels?.waiting, {
                path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2',
                className: 'glpivisuals-type-amber',
            });
        }
        const ticketStatusLabels = new Map();
        for (const [original, custom] of Object.entries(settings.ticket_status_labels ?? {})) {
            const keyText = original.replace(/\s+/g, ' ').trim();
            const valText = typeof custom === 'string' ? custom.trim() : '';
            if (keyText && valText) ticketStatusLabels.set(keyText, valText);
        }
        const ticketStatusIdLabels = new Map();
        for (const [id, custom] of Object.entries(settings.ticket_status_id_labels ?? {})) {
            const valText = typeof custom === 'string' ? custom.trim() : '';
            if (valText) ticketStatusIdLabels.set(String(id), valText);
        }
        const isVisualsEnabled = () => preferences.enabled !== false;
        const updateColumnIcons = (container) => {
            const active = isVisualsEnabled();
            if (typeColumn) applyColumnIcons(container, [typeColumn], typeIcons, active && !!preferences[typeIconsPreference]);
            if (approvalColumns.length) {
                applyColumnIcons(container, approvalColumns, approvalIcons, active && !!preferences.ticketApprovalIcons, {
                    multiValue: true,
                    clearCellBackground: true,
                });
            }
            if (ticketStatusLabels.size) applyTicketStatusLabels(container, ticketStatusLabels, active);
        };
        const canEdit = settings.can_edit;
        const groupableColumns = new Set(settings.groupable_columns);
        const applyFormVisuals = () => {
            if (modules.has('labels')) renameFields(settings.labels.field);
            if (kind === 'tickets' && ticketStatusIdLabels.size) renameTicketStatusFormOptions(ticketStatusIdLabels);
            if (kind === 'tickets' && route[2] && modules.has('ticket_service_levels')) {
                redesignServiceLevels(settings.has_olas !== false);
            }
        };
        applyFormVisuals();
        if (route[2]) {
            let scheduled = false;
            const scheduleFormVisuals = () => {
                if (scheduled) return;
                scheduled = true;
                requestAnimationFrame(() => {
                    scheduled = false;
                    applyFormVisuals();
                });
            };
            const observeRoot = document.querySelector('#tabspanel, main, .page-body') ?? document.body;
            if (observeRoot) {
                new MutationObserver(scheduleFormVisuals).observe(observeRoot, {childList: true, subtree: true});
            }
            $(document).on('glpi.tab.loaded', scheduleFormVisuals);
            return;
        }

        let levels = modules.has('grouping') && Array.isArray(preferences.levels) ? preferences.levels.slice(0, 3) : [];
        let preset = 0;
        let presetSort = null;
        let activeRequest;

        const scrollTopButton = element('button', '', 'glpivisuals-scroll-top');
        scrollTopButton.type = 'button';
        scrollTopButton.title = 'Volver arriba';
        scrollTopButton.setAttribute('aria-label', 'Volver arriba');
        scrollTopButton.classList.toggle('glpivisuals-dark-table-header', settings.dark_table_header !== false);
        scrollTopButton.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m0 0-6 6m6-6 6 6"/></svg>';
        scrollTopButton.addEventListener('click', () => {
            const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({top: 0, behavior: reduced ? 'auto' : 'smooth'});
        });
        document.body.append(scrollTopButton);

        const updateScrollTop = () => {
            if (!isVisualsEnabled()) {
                scrollTopButton.classList.remove('is-visible');
                scrollTopButton.tabIndex = -1;
                scrollTopButton.setAttribute('aria-hidden', 'true');
                return;
            }
            const header = document.querySelector('.glpivisuals-results > table > thead')
                ?? document.querySelector('form.masssearchform table.search-results > thead');
            const rect = header?.getBoundingClientRect();
            const bar = document.querySelector('.glpivisuals-search-controls');
            const threshold = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
            const show = Boolean(rect && rect.height > 0 && rect.bottom <= threshold);
            scrollTopButton.classList.toggle('is-visible', show);
            scrollTopButton.tabIndex = show ? 0 : -1;
            scrollTopButton.setAttribute('aria-hidden', show ? 'false' : 'true');
        };
        window.addEventListener('scroll', updateScrollTop, {passive: true});
        window.addEventListener('resize', updateScrollTop, {passive: true});

        const mount = () => {
            const native = document.querySelector('form.masssearchform table.search-results');
            const card = native?.closest('.search-card');
            if (!card) return;
            const nativeForm = native.closest('form');
            const nativeViewport = native.closest('.table-responsive-lg');
            const nativeFooter = nativeForm.querySelector('.search-footer');
            nativeFooter?.classList.remove('d-xxl-none');
            const nativeSelectAll = native.querySelector('thead .massive_action_checkbox');
            updateColumnIcons(native);
            if (card.querySelector('.glpivisuals-toolbar')) {
                if (isVisualsEnabled()) enableColumnResize(native);
                else disableColumnResize(native);
                return;
            }
            if (typeColumn || approvalColumns.length || ticketStatusLabels.size) {
                const observer = new MutationObserver(() => {
                    if (!isVisualsEnabled()) return;
                    if ((typeColumn && preferences[typeIconsPreference])
                        || (approvalColumns.length && preferences.ticketApprovalIcons)
                        || ticketStatusLabels.size
                    ) {
                        updateColumnIcons(card);
                    }
                });
                observer.observe(card, {childList: true, subtree: true, characterData: true});
            }

            const nativeColumns = [...native.querySelectorAll('thead [data-searchopt-id]')];
            const choices = {...settings.dimensions};
            const applyHeaderLabels = (active) => {
                for (const column of nativeColumns) {
                    const id = column.dataset.searchoptId;
                    const label = settings.labels.header[id];
                    if (!label) continue;
                    const titleNode = [...column.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
                    if (!titleNode) continue;
                    if (column.dataset.glpivisualsOriginalHeader === undefined) {
                        column.dataset.glpivisualsOriginalHeader = titleNode.textContent;
                    }
                    titleNode.textContent = active ? label + ' ' : column.dataset.glpivisualsOriginalHeader;
                }
            };
            for (const column of nativeColumns) {
                const id = column.dataset.searchoptId;
                const label = settings.labels.header[id];
                if (groupableColumns.has(Number(id))) {
                    choices['col:' + id] = label || column.textContent.trim();
                }
            }
            applyHeaderLabels(isVisualsEnabled());
            if (isVisualsEnabled()) enableColumnResize(native);

            const toolbar = element('div', '', 'glpivisuals-toolbar card-body py-2 d-flex align-items-center');
            const expand = button('');
            if (settings.group_toggle_icon !== false) {
                expand.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 7 6 6 6-6m-12 6 6 6 6-6"/></svg>';
            }
            const expandPath = expand.querySelector('path');
            const disable = button('Borrar agrupación');
            const clearGroupingBar = iconButton('Borrar agrupación', 'M18 6 6 18M6 6l12 12', 'py-1 btn-outline-danger me-1 me-xl-2 d-none');
            let rendered;
            let pager;
            let currentStart = 0;
            let hidden = [];
            let nativeChecked = [];
            let displayedColumns = nativeColumns.map((cell) => Number(cell.dataset.searchoptId));
            const editors = [];
            let groupingToggle;
            let presetsToggle;
            const subOptionInputs = [];
            let menuAnchor = card.querySelector('[data-testid="search-sorts-panel"]');
            const controls = card.querySelector('.search-header:not(.massiveactions-control), .search-controls');
            if (controls) {
                controls.after(toolbar);
            }
            if (!toolbar.isConnected) card.prepend(toolbar);
            const syncCardChrome = (active) => {
                if (controls) {
                    card.classList.toggle('glpivisuals-separated-search', active);
                    card.classList.toggle('glpivisuals-dark-table-header', active && settings.dark_table_header !== false);
                    controls.classList.toggle('glpivisuals-search-controls', active);
                }
            };
            syncCardChrome(isVisualsEnabled());
            const report = (message, tone = 'info') => { showToast(message, tone); };
            const mountMenu = (menu) => {
                if (menuAnchor) menuAnchor.after(menu);
                else (card.querySelector('.primary-controls') ?? toolbar).append(menu);
                menuAnchor = menu;
            };

            function restore() {
                if (rendered) {
                    rendered.remove();
                    rendered = null;
                    nativeChecked.forEach((checkbox) => { checkbox.checked = true; });
                    nativeChecked = [];
                    nativeSelectAll?.dispatchEvent(new Event('change', {bubbles: true}));
                }
                if (pager) {
                    pager.remove();
                    pager = null;
                }
                hidden.forEach((node) => node.classList.remove('d-none'));
                hidden = [];
                expand.classList.add('d-none');
                disable.hidden = !levels.length;
                clearGroupingBar.classList.toggle('d-none', !levels.length || !isVisualsEnabled());
                displayedColumns = nativeColumns.map((cell) => Number(cell.dataset.searchoptId));
            }

            function populateLevels() {
                groupingToggle?.classList.toggle('btn-active-sort', levels.length > 0);
                const sortedChoices = Object.entries(choices).sort(([, labelA], [, labelB]) => compareText(labelA, labelB));
                editors.forEach((field, index) => {
                    field.replaceChildren();
                    option(field, '', 'Sin agrupación');
                    for (const [id, label] of sortedChoices) {
                        if (!levels.slice(0, index).includes(id)) option(field, id, label);
                    }
                    field.value = levels[index] ?? '';
                    field.disabled = index > 0 && !levels[index - 1];
                });
            }

            function syncSelection(changed) {
                const selectAll = rendered.querySelector('[data-glpivisuals-select-all]');
                if (!selectAll) return;
                const boxes = [...rendered.querySelectorAll('.massive_action_checkbox')];
                const visible = boxes.filter((box) => !box.closest('tr').hidden);
                if (changed === selectAll) {
                    const names = new Set(visible.map((box) => box.name));
                    boxes.forEach((box) => { if (names.has(box.name)) box.checked = selectAll.checked; });
                } else if (changed?.matches('.massive_action_checkbox')) {
                    boxes.forEach((box) => { if (box.name === changed.name) box.checked = changed.checked; });
                }
                const checked = visible.filter((box) => box.checked).length;
                selectAll.disabled = visible.length === 0;
                selectAll.checked = checked > 0 && checked === visible.length;
                selectAll.indeterminate = checked > 0 && checked < visible.length;
                nativeSelectAll.dispatchEvent(new Event('change', {bubbles: true}));
            }

            function syncExpand() {
                const all = !rendered.querySelector('[data-group][aria-expanded="false"]');
                expand.title = all ? 'Contraer todo' : 'Desplegar todo';
                expand.setAttribute('aria-label', expand.title);
                if (expandPath) {
                    expandPath.setAttribute('transform', all ? 'rotate(180 12 12)' : '');
                } else {
                    expand.textContent = expand.title;
                }
                expand.classList.toggle('d-none', !rendered.querySelector('[data-group]'));
                syncSelection();
            }

            const refresh = async (loadPreset = false, start = 0) => {
                activeRequest?.abort();
                const request = new AbortController();
                activeRequest = request;
                restore();
                card.removeAttribute('aria-busy');
                report('');
                if (!isVisualsEnabled()) {
                    applyComfort(card, false);
                    disableColumnResize(native);
                    updateColumnIcons(native);
                    updateScrollTop();
                    return;
                }
                applyComfort(card, modules.has('comfort') && !!preferences.comfort);
                const followUp = canFollowUp && preferences.followUp !== false;
                if (!levels.length && !preset && !canEdit && !followUp) {
                    enableColumnResize(native);
                    updateColumnIcons(native);
                    updateScrollTop();
                    return;
                }

                const query = searchParams();
                if (presetSort) {
                    for (const param of [...query.keys()]) {
                        if (/^(sort|order)(\[|$)/.test(param)) query.delete(param);
                    }
                    presetSort.sort.forEach((id, index) => {
                        query.append(`sort[${index}]`, id);
                        query.append(`order[${index}]`, presetSort.order[index] || 'ASC');
                    });
                }
                if (start > 0) query.set('start', start);
                if (preferences.pageSize > 0) query.set('limit', preferences.pageSize);
                if (nativeSelectAll) query.set('selection', '1');
                if (canFollowUp && !followUp) query.set('follow_up', '0');
                if (preset) query.set('preset', preset);
                if (!loadPreset) {
                    (levels.length ? levels : ['']).forEach((level) => query.append('levels[]', level));
                }
                card.setAttribute('aria-busy', 'true');
                try {
                    const data = await json('/rows?' + query, {signal: request.signal});
                    if (request.signal.aborted || !card.isConnected) return;
                    levels = data.levels;
                    Object.assign(choices, data.choices);
                    populateLevels();
                    displayedColumns = data.columns;
                    const fragment = document.createElement('template');
                    fragment.innerHTML = data.html;
                    rendered = fragment.content.firstElementChild;
                    for (const cell of rendered.querySelectorAll('[data-edit-cell]')) {
                        const value = element('div', '', 'glpivisuals-cell-value');
                        value.append(...cell.childNodes);
                        const edit = button('');
                        edit.classList.add('btn-icon', 'glpivisuals-cell-edit');
                        edit.dataset.edit = cell.dataset.editCell;
                        edit.dataset.field = cell.dataset.field;
                        edit.title = 'Editar ' + cell.dataset.fieldLabel;
                        edit.setAttribute('aria-label', edit.title);
                        const icon = element('i', '', 'ti ti-pencil');
                        icon.setAttribute('aria-hidden', 'true');
                        edit.append(icon);
                        cell.append(value, edit);
                    }
                    updateColumnIcons(rendered);
                    nativeChecked = [...native.querySelectorAll('.massive_action_checkbox:checked')];
                    nativeChecked.forEach((checkbox) => { checkbox.checked = false; });
                    hidden = [native, ...card.querySelectorAll('.search-footer')]
                        .filter((node) => !node.classList.contains('d-none'));
                    const browse = card.querySelector(`button[onclick*="toogle('browse'"]`);
                    if (kind === 'users' && levels.length && browse && !browse.classList.contains('d-none')) hidden.push(browse);
                    hidden.forEach((node) => node.classList.add('d-none'));
                    nativeForm.append(rendered);
                    currentStart = data.pagination?.start ?? 0;
                    if (data.classic_pager) {
                        const {limit, total} = data.pagination;
                        const last = Math.floor((total - 1) / limit) * limit;
                        pager = element('nav', '', 'card-footer search-footer d-flex flex-wrap align-items-center justify-content-between gap-2');
                        pager.setAttribute('aria-label', 'Paginación de resultados');
                        pager.tabIndex = -1;
                        pager.innerHTML = data.classic_pager;
                        pager.addEventListener('click', async (event) => {
                            const link = event.target.closest('a[data-start]');
                            if (!link) return;
                            event.preventDefault();
                            event.stopPropagation();
                            if (link.getAttribute('aria-disabled') === 'true') return;
                            const offset = link.classList.contains('page-link-last') ? last : Number(link.dataset.start);
                            if (offset === currentStart) return;
                            await refresh(false, offset);
                            pager?.focus();
                        });
                        for (const [index, size] of [...pager.querySelectorAll('select')].entries()) {
                            size.value = String(limit);
                            if (!size.value) option(size, limit, limit).selected = true;
                            size.addEventListener('change', async (event) => {
                                event.stopPropagation();
                                preferences.pageSize = Number(size.value);
                                savePreferences();
                                await refresh();
                                pager?.querySelectorAll('select')[index]?.focus();
                            });
                        }
                        nativeForm.append(pager);
                    }
                    rendered.addEventListener('change', (event) => {
                        if (event.target.matches('.massive_action_checkbox, [data-glpivisuals-select-all]')) {
                            syncSelection(event.target);
                        }
                    });
                    enableColumnResize(rendered.querySelector('table'));
                    syncExpand();
                    disable.hidden = !levels.length;
                    clearGroupingBar.classList.toggle('d-none', !levels.length || !isVisualsEnabled());
                    applyComfort(card, modules.has('comfort') && !!preferences.comfort);
                } catch (error) {
                    if (!request.signal.aborted) report(error.message, 'error');
                } finally {
                    if (activeRequest === request) card.removeAttribute('aria-busy');
                }
            };

            if (modules.has('grouping')) {
                const grouping = element('div', '', 'dropdown d-inline-block me-1 me-xl-2');
                const toggle = button('');
                groupingToggle = toggle;
                toggle.className = 'btn btn-sm py-1 btn-ghost-secondary dropdown-toggle';
                toggle.dataset.bsToggle = 'dropdown';
                toggle.dataset.bsAutoClose = 'outside';
                toggle.setAttribute('aria-expanded', 'false');
                toggle.setAttribute('aria-label', 'Agrupar');
                const icon = element('i', '', 'ti ti-list-tree');
                icon.setAttribute('aria-hidden', 'true');
                toggle.append(icon, document.createTextNode(' '), element('span', 'Agrupar', 'd-none d-xl-inline-block'));
                const panel = element('div', '', 'dropdown-menu dropdown-menu-card p-3 glpivisuals-grouping-panel');
                grouping.append(toggle, panel);

                mountMenu(grouping);
                expand.className = 'btn btn-sm py-1 btn-outline-secondary me-1 me-xl-2 d-none';
                expand.classList.toggle('btn-icon', expandPath !== null);
                mountMenu(expand);
                mountMenu(clearGroupingBar);

                for (let index = 0; index < 3; index++) {
                    const field = select('Agrupar por nivel ' + (index + 1));
                    const label = element('label', 'Nivel ' + (index + 1), 'form-label glpivisuals-grouping-level mb-2');
                    label.append(field);
                    editors.push(field);
                    field.addEventListener('change', () => {
                        levels = levels.slice(0, index);
                        if (field.value) levels.push(field.value);
                        preferences.levels = levels;
                        savePreferences();
                        populateLevels();
                        refresh();
                    });
                    panel.append(label);
                }
                populateLevels();
                expand.addEventListener('click', () => {
                    if (!rendered) return;
                    const expandAll = Boolean(rendered.querySelector('[data-group][aria-expanded="false"]'));
                    for (const group of rendered.querySelectorAll('[data-group]')) group.setAttribute('aria-expanded', String(expandAll));
                    syncGroups(rendered);
                    syncExpand();
                });
                const actions = element('div', '', 'd-flex flex-wrap gap-2 mt-3');
                disable.className = 'btn btn-sm btn-warning';
                actions.append(disable);
                panel.append(actions);
            }

            disable.hidden = true;
            if (modules.has('grouping')) {
                const clearGrouping = () => {
                    levels = [];
                    preferences.levels = [];
                    savePreferences();
                    populateLevels();
                    refresh();
                };
                disable.addEventListener('click', clearGrouping);
                clearGroupingBar.addEventListener('click', clearGrouping);
            }

            const nativeType = kind === 'accounts'
                ? document.querySelector('button[data-bs-target="#seetypemodal"]') : null;
            const configMenu = element('div', '', 'dropdown d-inline-block me-1 me-xl-2');
            const configToggle = button('');
            configToggle.className = 'btn btn-sm btn-ghost-secondary py-1 dropdown-toggle';
            configToggle.dataset.bsToggle = 'dropdown';
            configToggle.dataset.bsAutoClose = 'outside';
            configToggle.setAttribute('aria-expanded', 'false');
            configToggle.setAttribute('aria-label', 'Configuración de vista');
            const configIcon = element('i', '', 'ti ti-settings');
            configIcon.setAttribute('aria-hidden', 'true');
            configToggle.append(configIcon, document.createTextNode(' '), element('span', 'Configuración', 'd-none d-xl-inline-block'));
            const configPanel = element('div', '', 'dropdown-menu dropdown-menu-card p-3 glpivisuals-view-options');

            const syncEnabledState = () => {
                const active = isVisualsEnabled();
                if (groupingToggle) {
                    groupingToggle.disabled = !active;
                    groupingToggle.setAttribute('aria-disabled', String(!active));
                    if (!active) {
                        groupingToggle.classList.remove('btn-active-sort', 'show');
                        groupingToggle.nextElementSibling?.classList.remove('show');
                        groupingToggle.setAttribute('aria-expanded', 'false');
                    } else {
                        groupingToggle.classList.toggle('btn-active-sort', levels.length > 0);
                    }
                }
                if (!active) {
                    expand.classList.add('d-none');
                    clearGroupingBar.classList.add('d-none');
                } else {
                    clearGroupingBar.classList.toggle('d-none', !levels.length);
                }
                if (presetsToggle) {
                    presetsToggle.disabled = !active;
                    presetsToggle.setAttribute('aria-disabled', String(!active));
                    if (!active) {
                        presetsToggle.classList.remove('btn-active-sort', 'show');
                        presetsToggle.nextElementSibling?.classList.remove('show');
                        presetsToggle.setAttribute('aria-expanded', 'false');
                    } else {
                        presetsToggle.classList.toggle('btn-active-sort', preset !== 0);
                    }
                }
                for (const input of subOptionInputs) {
                    input.disabled = !active;
                }
                if (nativeType) {
                    nativeType.classList.toggle('d-none', active && preferences.typeView === false);
                }
                configToggle.classList.toggle('btn-active-sort', active && subOptionInputs.some((input) => input.checked));
            };

            const masterLabel = element('label', '', 'form-check form-switch mb-0');
            const masterSwitch = document.createElement('input');
            masterSwitch.type = 'checkbox';
            masterSwitch.role = 'switch';
            masterSwitch.className = 'form-check-input';
            masterSwitch.checked = isVisualsEnabled();
            masterSwitch.addEventListener('change', () => {
                preferences.enabled = masterSwitch.checked;
                savePreferences();
                const active = isVisualsEnabled();
                syncCardChrome(active);
                applyHeaderLabels(active);
                syncEnabledState();
                refresh(Boolean(active && preset), active && preset ? 0 : Number(nativeForm.dataset.start) || 0);
                updateScrollTop();
            });
            masterLabel.append(masterSwitch, element('span', 'Activar visualización de GLPI Visuals', 'form-check-label fw-semibold'));
            configPanel.append(masterLabel);

            const hasSubOptions = modules.has('comfort') || nativeType || canFollowUp || typeColumn || approvalColumns.length;
            if (hasSubOptions) {
                configPanel.append(element('hr', '', 'dropdown-divider'));
            }
            const addOption = (text, checked, change) => {
                const label = element('label', '', 'form-check mb-0');
                const check = document.createElement('input');
                check.type = 'checkbox';
                check.className = 'form-check-input';
                check.checked = checked;
                check.addEventListener('change', () => {
                    change(check.checked);
                    syncEnabledState();
                });
                subOptionInputs.push(check);
                label.append(check, element('span', text, 'form-check-label'));
                configPanel.append(label);
            };
            if (modules.has('comfort')) {
                addOption('Alta legibilidad', !!preferences.comfort, (checked) => {
                    preferences.comfort = checked;
                    savePreferences();
                    if (isVisualsEnabled()) applyComfort(card, checked);
                });
            }
            if (canFollowUp) {
                addOption('Seguimiento', preferences.followUp !== false, (checked) => {
                    preferences.followUp = checked;
                    savePreferences();
                    if (isVisualsEnabled()) refresh();
                });
            }
            if (typeColumn) {
                addOption('Mostrar el tipo con iconos', !!preferences[typeIconsPreference], (checked) => {
                    preferences[typeIconsPreference] = checked;
                    savePreferences();
                    if (isVisualsEnabled()) updateColumnIcons(card);
                });
            }
            if (approvalColumns.length) {
                addOption('Mostrar el estado de aprobación con iconos', !!preferences.ticketApprovalIcons, (checked) => {
                    preferences.ticketApprovalIcons = checked;
                    savePreferences();
                    if (isVisualsEnabled()) updateColumnIcons(card);
                });
            }
            if (nativeType) {
                addOption('Botón de «Vista por tipo»', preferences.typeView !== false, (checked) => {
                    preferences.typeView = checked;
                    if (isVisualsEnabled()) nativeType.classList.toggle('d-none', !checked);
                    savePreferences();
                });
            }
            configMenu.append(configToggle, configPanel);
            mountMenu(configMenu);

            if (modules.has('presets')) {
                const dropdown = element('div', '', 'dropdown d-inline-block me-1 me-xl-2');
                const toggle = button('');
                presetsToggle = toggle;
                toggle.className = 'btn btn-sm btn-ghost-secondary py-1 dropdown-toggle';
                toggle.dataset.bsToggle = 'dropdown';
                toggle.dataset.bsAutoClose = 'outside';
                toggle.setAttribute('aria-expanded', 'false');
                toggle.setAttribute('aria-label', 'Vistas guardadas');
                const icon = element('i', '', 'ti ti-bookmarks');
                icon.setAttribute('aria-hidden', 'true');
                toggle.append(icon, document.createTextNode(' '), element('span', 'Vistas guardadas', 'd-none d-xl-inline-block'));
                const panel = element('div', '', 'dropdown-menu dropdown-menu-card p-3 glpivisuals-grouping-panel');
                const menu = select('Vistas guardadas');
                const remove = button('Eliminar vista');
                remove.className = 'btn btn-sm btn-outline-danger';
                const populatePresets = () => {
                    menu.replaceChildren();
                    option(menu, '0', 'Vista habitual');
                    settings.presets.forEach((view) => option(menu, view.id, view.name + (view.scope === 'private' ? '' : ' · compartida')));
                    menu.value = String(preset);
                    toggle.classList.toggle('btn-active-sort', preset !== 0);
                    remove.hidden = !settings.presets.some((view) => view.id === preset && view.owner);
                };
                menu.addEventListener('change', () => {
                    preset = Number(menu.value);
                    presetSort = null;
                    levels = modules.has('grouping') && Array.isArray(preferences.levels) ? preferences.levels : [];
                    populatePresets();
                    populateLevels();
                    refresh(Boolean(preset));
                });
                populatePresets();
                const save = button('Guardar vista');
                save.className = 'btn btn-sm btn-primary';
                const form = element('form', '', 'row g-2');
                form.hidden = true;
                const destination = select('Destino de la vista');
                const destinationLabel = element('label', 'Guardar en', 'form-label mb-0');
                destinationLabel.append(destination);
                const name = document.createElement('input');
                name.required = true;
                name.maxLength = 100;
                name.className = 'form-control form-control-sm';
                name.placeholder = 'Nombre de la vista';
                name.setAttribute('aria-label', 'Nombre de la vista');
                const sharing = select('Compartir con');
                for (const [id, label] of Object.entries(settings.scopes)) option(sharing, id, label);
                const submit = element('button', 'Guardar', 'btn btn-sm btn-primary');
                submit.type = 'submit';
                const cancel = button('Cancelar');
                cancel.className = 'btn btn-sm btn-outline-secondary';
                cancel.addEventListener('click', () => { form.hidden = true; save.focus(); });
                const syncDestination = () => {
                    const updating = destination.value !== '0';
                    name.hidden = sharing.hidden = updating;
                    name.disabled = sharing.disabled = updating;
                    submit.textContent = updating ? 'Actualizar vista' : 'Guardar como nueva';
                };
                destination.addEventListener('change', syncDestination);
                const formActions = element('div', '', 'd-flex flex-wrap gap-2');
                formActions.append(submit, cancel);
                form.append(destinationLabel, name, sharing, formActions);
                save.addEventListener('click', () => {
                    destination.replaceChildren();
                    option(destination, '0', 'Vista nueva');
                    for (const view of settings.presets.filter((view) => view.owner)) {
                        option(destination, view.id, view.name + (view.scope === 'private' ? '' : ' · compartida'));
                    }
                    destination.value = settings.presets.some((view) => view.id === preset && view.owner) ? String(preset) : '0';
                    syncDestination();
                    form.hidden = false;
                    destination.focus();
                });
                form.addEventListener('submit', async (event) => {
                    event.preventDefault();
                    if (card.hasAttribute('aria-busy')) {
                        report('Espera a que termine de cargar la vista.');
                        return;
                    }
                    const target = Number(destination.value);
                    submit.disabled = true;
                    try {
                        const query = searchParams();
                        const data = await json('/presets?' + query, {
                            method: 'POST', headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({
                                name: name.value, sharing: sharing.value, columns: displayedColumns,
                                levels, source_preset: preset, target_preset: target,
                            }),
                        });
                        settings.presets = data.presets;
                        populatePresets();
                        form.reset();
                        form.hidden = true;
                        report(target ? 'Vista actualizada.' : 'Vista guardada.', 'success');
                    } catch (error) {
                        report(error.message, 'error');
                    } finally {
                        submit.disabled = false;
                    }
                });
                remove.addEventListener('click', async () => {
                    if (!preset || !window.confirm('¿Eliminar esta vista guardada?')) return;
                    try {
                        const data = await json('/presets/' + preset, {method: 'DELETE'});
                        settings.presets = data.presets;
                        preset = 0;
                        levels = modules.has('grouping') && Array.isArray(preferences.levels) ? preferences.levels : [];
                        populatePresets();
                        await refresh();
                        report('Vista eliminada.', 'success');
                    } catch (error) {
                        report(error.message, 'error');
                    }
                });
                const actions = element('div', '', 'd-flex flex-wrap gap-2 mt-2');
                actions.append(save, remove);
                form.classList.add('mt-2');
                panel.append(menu, actions, form);
                dropdown.append(toggle, panel);
                mountMenu(dropdown);
            }

            card.addEventListener('click', (event) => {
                const group = event.target.closest('[data-group]');
                if (group && rendered?.contains(group)) {
                    group.setAttribute('aria-expanded', String(group.getAttribute('aria-expanded') !== 'true'));
                    syncGroups(rendered);
                    syncExpand();
                }
                const edit = event.target.closest('[data-edit]');
                if (edit && rendered?.contains(edit)) editCell(edit, () => refresh(false, currentStart), report);
                const sortHeader = event.target.closest('th[data-glpivisuals-sort-id]:not([data-glpivisuals-nosort])');
                if (sortHeader && rendered?.contains(sortHeader) && !event.target.closest('.glpivisuals-column-handle')) {
                    const lastResize = Number(sortHeader.closest('table')?.dataset.glpivisualsJustResized || 0);
                    if (Date.now() - lastResize < 250) return;
                    const sortId = sortHeader.dataset.glpivisualsSortId;
                    const multisort = event.ctrlKey || event.metaKey;
                    const nativeHeader = !preset
                        ? native.querySelector(`thead th[data-searchopt-id="${CSS.escape(sortId)}"]:not([data-nosort])`)
                        : null;
                    if (nativeHeader) {
                        $(nativeHeader).trigger($.Event('click', {ctrlKey: event.ctrlKey, metaKey: event.metaKey}));
                    } else {
                        const headers = [...rendered.querySelectorAll('thead th[data-glpivisuals-sort-id]:not([data-glpivisuals-nosort])')];
                        const sorted = headers
                            .filter((h) => h.dataset.glpivisualsSortNum !== undefined)
                            .sort((a, b) => Number(a.dataset.glpivisualsSortNum) - Number(b.dataset.glpivisualsSortNum));
                        const currentOrder = sortHeader.dataset.glpivisualsSortOrder || 'nosort';
                        const nextOrder = currentOrder === 'ASC'
                            ? 'DESC'
                            : (currentOrder === 'DESC' && sorted.length > 1 ? 'nosort' : 'ASC');
                        const nextSort = [];
                        const nextOrders = [];
                        if (multisort || (currentOrder !== 'nosort')) {
                            for (const h of sorted) {
                                const id = h.dataset.glpivisualsSortId;
                                const order = id === sortId ? nextOrder : (h.dataset.glpivisualsSortOrder || 'ASC');
                                if (order !== 'nosort') {
                                    nextSort.push(id);
                                    nextOrders.push(order);
                                }
                            }
                            if (!sorted.includes(sortHeader) && nextOrder !== 'nosort') {
                                nextSort.push(sortId);
                                nextOrders.push(nextOrder);
                            }
                        } else {
                            nextSort.push(sortId);
                            nextOrders.push('ASC');
                        }
                        presetSort = {sort: nextSort, order: nextOrders};
                        refresh(false, 0);
                    }
                }
            });
            card.addEventListener('keydown', (event) => {
                if (!modules.has('comfort') || !preferences.comfort || !event.target.matches('tr')) return;
                const row = event.target;
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
                const visible = [...row.closest('table').querySelectorAll('tbody tr')].filter((item) => !item.hidden);
                if (!visible.length) return;
                const index = visible.indexOf(row);
                const destination = {Home: 0, End: visible.length - 1, ArrowDown: index + 1, ArrowUp: index - 1}[event.key];
                if (visible[destination]) {
                    event.preventDefault();
                    visible[destination].focus();
                }
            });
            syncEnabledState();
            refresh(Boolean(isVisualsEnabled() && preset), isVisualsEnabled() && preset ? 0 : Number(nativeForm.dataset.start) || 0);
        };

        $(document).on('search_refresh', '.search-results', () => {
            presetSort = null;
            if (preset) {
                preset = 0;
                levels = modules.has('grouping') && Array.isArray(preferences.levels) ? preferences.levels : [];
            }
            mount();
            updateScrollTop();
        });
        mount();
        updateScrollTop();
    });
})();
