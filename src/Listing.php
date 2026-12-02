<?php

namespace GlpiPlugin\Glpivisuals;

use CommonITILActor;
use Computer;
use Dropdown;
use Group;
use Group_Ticket;
use Group_User;
use ITILCategory;
use Location;
use Phone;
use Search;
use State;
use Ticket;
use Ticket_User;
use UserCategory;

final class Listing
{
    public const FILTERS = ['criteria', 'metacriteria', 'sort', 'order', 'is_deleted', 'nodefault'];
    public const DIMENSIONS = [
        'tickets' => ['requester_group' => 'Grupo del solicitante', 'requester' => 'Solicitante', 'category' => 'Categoría raíz', 'subcategory' => 'Subcategoría'],
        'computers' => ['location' => 'Ubicación', 'state' => 'Estado del ordenador'],
        'phones' => ['location' => 'Ubicación', 'state' => 'Estado del teléfono'],
        'users' => ['group' => 'Grupo', 'supervisor' => 'Supervisor', 'category' => 'Categoría del usuario'],
        'accounts' => ['type' => 'Tipo de cuenta', 'state' => 'Estado de la cuenta'],
    ];

    public static function filters(array $query, string $itemtype): array
    {
        $keys = array_flip(self::FILTERS);
        return array_intersect_key($query, $keys) + array_intersect_key($_SESSION['glpisearch'][$itemtype] ?? [], $keys);
    }

    public static function search(string $itemtype, array $filters, array $columns, int $start, int $limit, bool $all = false): array
    {
        $previous = $_SESSION['glpisearch'][$itemtype] ?? null;
        try {
            $params = Search::manageParams($itemtype, $filters, false);
            $overrides = $all
                ? ['start' => 0, 'export_all' => 1, 'display_type' => Search::HTML_OUTPUT]
                : ['start' => $start, 'list_limit' => $limit, 'export_all' => 0, 'display_type' => Search::HTML_OUTPUT];
            $result = Search::getDatas($itemtype, array_replace($params, $overrides), $columns);
            return ($result['data'] ?? []) + [
                'start' => (int) ($result['search']['start'] ?? ($all ? 0 : $start)),
                'sort' => array_values((array) ($result['search']['sort'] ?? [])),
                'order' => array_values((array) ($result['search']['order'] ?? [])),
            ];
        } finally {
            if ($previous === null) {
                unset($_SESSION['glpisearch'][$itemtype]);
            } else {
                $_SESSION['glpisearch'][$itemtype] = $previous;
            }
        }
    }

    public static function columns(array $columns, string $itemtype, array $labels): array
    {
        $visible = [];
        foreach ($columns as $column) {
            $field = strtolower((string) ($column['searchopt']['field'] ?? ''));
            if (preg_match('/password|passwd|secret|token|private_key|api_key/', $field)) {
                continue;
            }
            $column['label'] = $column['itemtype'] === $itemtype
                ? ($labels[(string) $column['id']] ?? $column['name']) : $column['name'];
            $visible[] = $column;
        }
        return $visible;
    }

    public static function tree(array $rows, array $levels, array $values): array
    {
        if (!$levels) {
            return $rows;
        }

        $level = array_shift($levels);
        $groups = [];
        foreach ($rows as $row) {
            $choices = $values[$level][(int) $row['id']] ?? ['empty' => __('None')];
            foreach ($choices as $key => $label) {
                $groups[$key]['label'] = $label;
                $groups[$key]['rows'][] = $row;
            }
        }
        uasort($groups, static fn(array $a, array $b): int => strnatcasecmp($a['label'], $b['label']));

        foreach ($groups as &$group) {
            $group['count'] = count($group['rows']);
            $group['items'] = self::tree($group['rows'], $levels, $values);
            unset($group['rows']);
        }
        unset($group);
        return array_values($groups);
    }

    public static function values(string $kind, string $itemtype, array $rows, array $columns, array $levels): array
    {
        $lookups = match ($kind) {
            'tickets' => [
                'requester_group' => [Group_Ticket::getTable(), 'tickets_id', 'groups_id', Group::getTable()],
                'requester' => [Ticket_User::getTable(), 'tickets_id', 'users_id', 'user'],
                'category' => [Ticket::getTable(), 'id', 'itilcategories_id', 'root'],
                'subcategory' => [Ticket::getTable(), 'id', 'itilcategories_id', 'path'],
            ],
            'computers' => [
                'location' => [Computer::getTable(), 'id', 'locations_id', Location::getTable()],
                'state' => [Computer::getTable(), 'id', 'states_id', State::getTable()],
            ],
            'phones' => [
                'location' => [Phone::getTable(), 'id', 'locations_id', Location::getTable()],
                'state' => [Phone::getTable(), 'id', 'states_id', State::getTable()],
            ],
            'users' => [
                'group' => [Group_User::getTable(), 'users_id', 'groups_id', Group::getTable()],
                'supervisor' => [$itemtype::getTable(), 'id', 'users_id_supervisor', 'user'],
                'category' => [$itemtype::getTable(), 'id', 'usercategories_id', UserCategory::getTable()],
            ],
            'accounts' => [
                'type' => [$itemtype::getTable(), 'id', 'plugin_accounts_accounttypes_id', 'glpi_plugin_accounts_accounttypes'],
                'state' => [$itemtype::getTable(), 'id', 'plugin_accounts_accountstates_id', 'glpi_plugin_accounts_accountstates'],
            ],
        };
        $values = [];
        foreach ($levels as $level) {
            if (isset($lookups[$level])) {
                $values[$level] = self::lookup($lookups[$level], array_column($rows, 'id'));
                continue;
            }
            foreach ($columns as $column) {
                if ($column['itemtype'] !== $itemtype || $level !== 'col:' . $column['id']) {
                    continue;
                }
                foreach ($rows as $row) {
                    $cell = $row[$itemtype . '_' . $column['id']] ?? [];
                    $parts = [];
                    foreach ($cell as $index => $entry) {
                        if (is_int($index) && is_array($entry) && isset($entry['name']) && is_scalar($entry['name'])) {
                            $name = self::text((string) $entry['name']);
                            if ($name !== '') {
                                $parts['value:' . ($entry['id'] ?? $name)] = $name;
                            }
                        }
                    }
                    if (count($parts) <= 1) {
                        $name = self::text((string) ($cell['displayname'] ?? ''));
                        if ($name !== '') {
                            $parts = $parts ? [array_key_first($parts) => $name] : ['value:' . $name => $name];
                        }
                    }
                    if ($parts) {
                        $values[$level][(int) $row['id']] = $parts;
                    }
                }
                break;
            }
        }
        return $values;
    }

    private static function text(string $value): string
    {
        return trim(html_entity_decode(strip_tags(preg_replace('/<br\s*\/?\s*>/i', ' / ', $value)), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }

    private static function lookup(array $definition, array $ids): array
    {
        global $DB;
        [$table, $key, $field, $label_table] = $definition;
        $result = [];
        $labels = [];
        $categories = [];
        foreach (array_chunk($ids, 500) as $chunk) {
            $where = [$key => $chunk];
            if ($table === Group_Ticket::getTable() || $table === Ticket_User::getTable()) {
                $where['type'] = CommonITILActor::REQUESTER;
            }
            foreach ($DB->request(['SELECT' => [$key, $field], 'FROM' => $table, 'WHERE' => $where]) as $entry) {
                $id = (int) $entry[$field];
                if (!isset($labels[$id])) {
                    $labels[$id] = [$id, __('None')];
                    if ($id && ($label_table === 'root' || $label_table === 'path')) {
                        $path = self::categoryPath($id, $categories);
                        $labels[$id] = $label_table === 'root'
                            ? [array_key_first($path) ?? 0, reset($path) ?: __('None')]
                            : [count($path) > 1 ? $id : 0, count($path) > 1 ? implode(' > ', array_slice($path, 1)) : 'Sin subcategoría'];
                    } elseif ($id) {
                        $labels[$id][1] = $label_table === 'user'
                            ? (getUserName($id) ?: __('None'))
                            : Dropdown::getDropdownName($label_table, $id, tooltip: false, default: __('None'));
                    } elseif ($label_table === 'path') {
                        $labels[$id][1] = 'Sin subcategoría';
                    }
                }
                [$bucket, $label] = $labels[$id];
                $result[(int) $entry[$key]][$bucket] = $label;
            }
        }
        return $result;
    }

    private static function categoryPath(int $id, array &$records): array
    {
        $category = new ITILCategory();
        $path = [];
        while ($id && !isset($path[$id])) {
            if (!array_key_exists($id, $records)) {
                $records[$id] = $category->getFromDB($id) ? $category->fields : null;
            }
            if ($records[$id] === null) {
                break;
            }
            $path[$id] = (string) $records[$id]['name'];
            $id = (int) $records[$id]['itilcategories_id'];
        }
        return array_reverse($path, true);
    }
}
