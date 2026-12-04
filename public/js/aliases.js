(() => {
    'use strict';

    document.addEventListener('DOMContentLoaded', () => {
        const editor = document.getElementById('glpivisuals-alias-editor');
        if (!editor) return;

        const catalog = JSON.parse(editor.dataset.catalog);
        const listNames = JSON.parse(editor.dataset.lists);
        const stored = editor.querySelector('input[name="rules"]');
        const rows = editor.querySelector('[data-rules]');
        const template = editor.querySelector('template');
        const add = editor.querySelector('[data-add]');
        const counter = editor.querySelector('[data-rules-count]');
        const emptyState = editor.querySelector('[data-rules-empty]');
        const editable = !editor.closest('fieldset').disabled;
        const limit = 300;

        function options(select, values, placeholder, selected = '') {
            select.replaceChildren(new Option(placeholder, ''));
            for (const [value, label] of Object.entries(values).sort((a, b) => a[1].localeCompare(b[1]))) {
                select.add(new Option(label, value));
            }
            if (selected !== '' && !Object.hasOwn(values, selected)) {
                select.add(new Option(String(selected), selected));
            }
            select.value = selected;
        }

        function controls(row) {
            return Object.fromEntries([...row.querySelectorAll('[data-rule]')].map((input) => [input.dataset.rule, input]));
        }

        function syncRows() {
            const count = rows.children.length;
            [...rows.children].forEach((row, index) => {
                row.querySelector('legend').textContent = 'Regla ' + (index + 1);
            });
            add.disabled = count >= limit;
            if (counter) {
                counter.textContent = count + (count === 1 ? ' regla' : ' reglas');
            }
            if (emptyState) {
                emptyState.hidden = count > 0;
            }
        }

        function addRow(rule = {}) {
            const row = template.content.firstElementChild.cloneNode(true);
            const fields = controls(row);
            const available = Object.fromEntries(Object.entries(listNames).filter(([kind]) => Object.hasOwn(catalog.lists, kind)));
            if (rule.list) available[rule.list] = listNames[rule.list] ?? rule.list;
            options(fields.list, available, 'Selecciona un listado', rule.list ?? '');
            options(fields.entity, catalog.entities, 'Cualquier entidad', rule.entity ?? '');
            options(fields.profile, catalog.profiles, 'Cualquier perfil', rule.profile ?? '');
            fields.target.value = rule.target ?? 'header';
            fields.label.value = rule.label ?? '';

            const showCustom = () => {
                fields.custom.disabled = fields.key.value !== ':custom';
                fields.custom.closest('label').hidden = fields.custom.disabled;
            };
            const updateKeys = (key = '') => {
                const entries = catalog.lists[fields.list.value]?.[fields.target.value] ?? {};
                const labels = Object.fromEntries(Object.entries(entries).map(([id, label]) => [id, label === id ? label : label + ' (' + id + ')']));
                const custom = Boolean(fields.list.value) && fields.target.value === 'field';
                const useCustom = custom && key !== '' && !Object.hasOwn(entries, key);
                if (custom) labels[':custom'] = 'Otro campo de formulario…';
                options(fields.key, labels, 'Selecciona una etiqueta', useCustom ? ':custom' : key);
                fields.custom.value = useCustom ? key : '';
                showCustom();
            };
            fields.list.addEventListener('change', () => updateKeys());
            fields.target.addEventListener('change', () => updateKeys());
            fields.key.addEventListener('change', showCustom);
            fields.label.addEventListener('input', () => fields.label.setCustomValidity(''));
            row.querySelector('[data-remove]').addEventListener('click', () => {
                const next = row.nextElementSibling ?? row.previousElementSibling;
                row.remove();
                syncRows();
                (next?.querySelector('[data-rule="list"]') ?? add).focus();
            });
            updateKeys(rule.key ?? '');
            rows.append(row);
            return fields.list;
        }

        for (const rule of JSON.parse(stored.value)) addRow(rule);
        add.hidden = !editable || !Object.keys(catalog.lists).length;
        syncRows();
        if (!editable) return;
        add.addEventListener('click', () => {
            const list = addRow();
            syncRows();
            list.focus();
        });
        editor.closest('form').addEventListener('submit', (event) => {
            const rules = [];
            for (const row of rows.children) {
                const {list, target, key, custom, label, entity, profile} = controls(row);
                const caption = label.value.trim();
                if (!caption) {
                    event.preventDefault();
                    label.setCustomValidity('Escribe el nuevo texto.');
                    label.reportValidity();
                    return;
                }
                const rule = {list: list.value, target: target.value, key: custom.disabled ? key.value : custom.value, label: caption};
                if (entity.value !== '') rule.entity = Number(entity.value);
                if (profile.value !== '') rule.profile = Number(profile.value);
                rules.push(rule);
            }
            stored.value = JSON.stringify(rules);
        });
    });
})();
