<?php

namespace GlpiPlugin\Glpivisuals;

use Computer;
use ComputerType;
use Config;
use Dropdown;
use Glpi\Exception\Http\AccessDeniedHttpException;
use GlpiPlugin\Accounts\Account;
use Group;
use Phone;
use PhoneType;
use Plugin;
use Session;
use Ticket;
use User;

final class Visuals
{
    public const CONTEXT = 'plugin:glpivisuals';
    public const PRESETS = 'glpi_plugin_glpivisuals_presets';
    public const KINDS = [
        'tickets' => Ticket::class, 'computers' => Computer::class, 'phones' => Phone::class, 'users' => User::class, 'accounts' => Account::class,
    ];
    public const LISTS = [
        'tickets' => 'Solicitudes', 'computers' => 'Ordenadores', 'phones' => 'Teléfonos', 'users' => 'Usuarios', 'accounts' => 'Cuentas',
    ];
    public const MODULES = [
        'grouping' => 'Agrupación de tablas',
        'comfort' => 'Alta legibilidad',
        'presets' => 'Vistas guardadas',
        'inline' => 'Edición en línea',
        'labels' => 'Renombrar cabeceras y campos',
        'stale' => 'Antigüedad y estancamiento de solicitudes',
        'ticket_type_icons' => 'Iconos de tipo en solicitudes',
        'ticket_approval_icons' => 'Iconos de estado de aprobación en solicitudes',
        'ticket_service_levels' => 'Rediseño de niveles de servicio (ANS/OLA) en solicitudes',
        'computer_type_icons' => 'Iconos de tipo en ordenadores',
        'phone_type_icons' => 'Iconos de tipo en teléfonos',
    ];
    public const COMPUTER_ICONS = [
        'desktop' => ['label' => 'Sobremesa', 'path' => 'M3 4h18v12H3zM8 21h8m-4-5v5'],
        'laptop' => ['label' => 'Portátil', 'path' => 'M5 5h14v11H5zM5 16l-3 4h20l-3-4'],
        'server' => ['label' => 'Servidor', 'path' => 'M3 4h18v7H3zM3 13h18v7H3zM7 7.5h.01M7 16.5h.01m4-9h6m-6 9h6'],
        'workstation' => ['label' => 'Estación de trabajo', 'path' => 'M2 5h13v10H2zM5 19h7m-3.5-4v4M18 4h4v15h-4zM20 7h.01'],
        'tablet' => ['label' => 'Tableta', 'path' => 'M5 3h14v18H5zM11 17h2'],
        'virtual' => ['label' => 'Máquina virtual', 'path' => 'm12 3 9 5v8l-9 5-9-5V8zm-9 5 9 5 9-5m-9 5v8'],
        'mini' => ['label' => 'Mini PC', 'path' => 'M3 8h18v8H3zM7 12h.01m4 0h6'],
    ];
    public const PHONE_ICONS = [
        'smartphone' => ['label' => 'Móvil / Smartphone', 'path' => 'M7 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm4 1h2m-1 12v.01'],
        'deskphone' => ['label' => 'Teléfono de mesa / IP', 'path' => 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'],
        'cordless' => ['label' => 'Inalámbrico / DECT', 'path' => 'M8 6h8v14H8zM10 3v3m2 4h.01M10 14h4m-4 3h4'],
        'conference' => ['label' => 'Teléfono de conferencias', 'path' => 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 3v3m0 12v3M4.2 7.5l2.6 1.5m10.4 6 2.6 1.5M19.8 7.5l-2.6 1.5M6.8 15l-2.6 1.5'],
        'headset' => ['label' => 'Auricular / Softphone', 'path' => 'M4 13a8 8 0 0 1 16 0m-16 0v3a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1H4zm16 0v3a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h2z'],
        'sim' => ['label' => 'Tarjeta SIM / Línea', 'path' => 'M6 4h8l4 4v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3 9h6v5H9zm3 0v5'],
    ];

    public static function settings(): array
    {
        $config = Config::getConfigurationValues(self::CONTEXT, ['settings']);
        return (json_decode($config['settings'] ?? '', true) ?: []) + [
            'lists' => array_keys(self::KINDS), 'modules' => ['grouping'],
            'stale_days' => 7, 'pending_days' => 3, 'rules' => [], 'computer_type_icons' => [],
            'phone_type_icons' => [],
            'ticket_status_labels' => [],
            'group_toggle_icon' => true, 'dark_table_header' => true,
        ];
    }

    public static function ticketStatuses(): array
    {
        return Ticket::getAllStatusArray(false);
    }

    /** @return array<string, string> Map of default GLPI status text to configured replacement. */
    public static function ticketStatusReplacements(array $settings): array
    {
        $configured = is_array($settings['ticket_status_labels'] ?? null) ? $settings['ticket_status_labels'] : [];
        if ($configured === []) {
            return [];
        }
        $map = [];
        foreach (self::ticketStatuses() as $id => $default) {
            $custom = trim((string) ($configured[$id] ?? ''));
            if ($custom !== '' && $custom !== $default) {
                $map[$default] = $custom;
            }
        }
        return $map;
    }

    public static function computerTypes(): array
    {
        global $DB;

        $types = [];
        $table = ComputerType::getTable();
        foreach ($DB->request(['SELECT' => 'id', 'FROM' => $table, 'ORDER' => 'name']) as $row) {
            $types[$row['id']] = Dropdown::getDropdownName($table, $row['id'], tooltip: false);
        }
        return $types;
    }

    public static function phoneTypes(): array
    {
        global $DB;

        $types = [];
        $table = PhoneType::getTable();
        foreach ($DB->request(['SELECT' => 'id', 'FROM' => $table, 'ORDER' => 'name']) as $row) {
            $types[$row['id']] = Dropdown::getDropdownName($table, $row['id'], tooltip: false);
        }
        return $types;
    }

    public static function itemtype(string $kind, array $settings): string
    {
        $class = self::KINDS[$kind] ?? null;
        if ($class === null || !in_array($kind, $settings['lists'], true)
            || ($kind === 'accounts' && (!Plugin::isPluginActive('accounts') || !Plugin::isPluginLoaded('accounts')))
            || !class_exists($class) || !$class::canView()
        ) {
            throw new AccessDeniedHttpException();
        }
        return $class;
    }

    public static function entity(): int
    {
        return (int) ($_SESSION['glpiactive_entity'] ?? 0);
    }

    public static function profile(): int
    {
        return (int) ($_SESSION['glpiactiveprofile']['id'] ?? 0);
    }

    public static function groups(): array
    {
        return array_values(array_unique(array_filter(array_map('intval', $_SESSION['glpigroups'] ?? []))));
    }

    public static function visiblePresets(string $kind): array
    {
        global $DB;
        $access = [
            ['scope' => 'private', 'users_id' => Session::getLoginUserID()],
            ['scope' => 'profile', 'scope_id' => self::profile()],
        ];
        if (self::groups()) {
            $access[] = ['scope' => 'group', 'scope_id' => self::groups()];
        }
        return iterator_to_array($DB->request([
            'FROM' => self::PRESETS,
            'WHERE' => ['kind' => $kind, 'entities_id' => self::entity(), ['OR' => $access]],
            'ORDER' => ['name', 'id'],
        ]), false);
    }

    public static function shareOptions(): array
    {
        $options = ['private' => 'Privada'];
        if (self::profile()) {
            $options['profile:' . self::profile()] = 'Compartida con mi perfil activo';
        }
        foreach (self::groups() as $group_id) {
            $group = new Group();
            if ($group->getFromDB($group_id)) {
                $options['group:' . $group_id] = 'Compartida con el grupo ' . $group->getName();
            }
        }
        return $options;
    }

    public static function labels(string $kind, array $settings): array
    {
        $labels = ['header' => [], 'field' => []];
        if (!in_array('labels', $settings['modules'], true)) {
            return $labels;
        }
        // Profile and entity rules override global rules. For ties, the last rule wins.
        $weights = [];
        foreach ($settings['rules'] as $rule) {
            if ($rule['list'] !== $kind || (isset($rule['entity']) && $rule['entity'] !== self::entity())
                || (isset($rule['profile']) && $rule['profile'] !== self::profile())
            ) {
                continue;
            }
            $type = $rule['target'];
            $key = $rule['key'];
            $weight = (int) isset($rule['entity']) + (int) isset($rule['profile']);
            if ($weight >= ($weights[$type][$key] ?? -1)) {
                $labels[$type][$key] = $rule['label'];
                $weights[$type][$key] = $weight;
            }
        }
        return $labels;
    }
}
