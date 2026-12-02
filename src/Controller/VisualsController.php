<?php

namespace GlpiPlugin\Glpivisuals\Controller;

use Glpi\Application\View\TemplateRenderer;
use Glpi\DependencyInjection\PublicService;
use Glpi\Exception\Http\AccessDeniedHttpException;
use Glpi\Search\SearchOption;
use GlpiPlugin\Glpivisuals\Listing;
use GlpiPlugin\Glpivisuals\Visuals;
use OLA;
use Session;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Ticket;
use TicketValidation;

final class VisualsController implements PublicService
{
    #[Route('/list/{kind}/state', name: 'state', methods: ['GET'])]
    public function state(string $kind): JsonResponse
    {
        [$settings, $itemtype] = $this->context($kind);
        $computer_icons = [];
        if ($kind === 'computers' && in_array('computer_type_icons', $settings['modules'], true)) {
            foreach (Visuals::computerTypes() as $id => $label) {
                $computer_icons[] = [
                    'label' => $label,
                    'path' => Visuals::COMPUTER_ICONS[$settings['computer_type_icons'][$id] ?? '']['path'] ?? null,
                ];
            }
        }
        $phone_icons = [];
        if ($kind === 'phones' && in_array('phone_type_icons', $settings['modules'], true)) {
            foreach (Visuals::phoneTypes() as $id => $label) {
                $phone_icons[] = [
                    'label' => $label,
                    'path' => Visuals::PHONE_ICONS[$settings['phone_type_icons'][$id] ?? '']['path'] ?? null,
                ];
            }
        }
        return $this->json([
            'modules' => $settings['modules'],
            'group_toggle_icon' => $settings['group_toggle_icon'],
            'dark_table_header' => $settings['dark_table_header'],
            'computer_type_icons' => $computer_icons,
            'phone_type_icons' => $phone_icons,
            'ticket_type_labels' => $kind === 'tickets' && in_array('ticket_type_icons', $settings['modules'], true) ? [
                'request' => Ticket::getTicketTypeName(Ticket::DEMAND_TYPE),
                'incident' => Ticket::getTicketTypeName(Ticket::INCIDENT_TYPE),
            ] : [],
            'ticket_approval_labels' => $kind === 'tickets' && in_array('ticket_approval_icons', $settings['modules'], true) ? [
                'accepted' => TicketValidation::getStatus(TicketValidation::ACCEPTED),
                'refused' => TicketValidation::getStatus(TicketValidation::REFUSED),
                'waiting' => TicketValidation::getStatus(TicketValidation::WAITING),
            ] : [],
            'ticket_approval_columns' => $kind === 'tickets' && in_array('ticket_approval_icons', $settings['modules'], true)
                ? $this->approvalColumns() : [],
            'ticket_status_labels' => $kind === 'tickets' ? Visuals::ticketStatusReplacements($settings) : [],
            'ticket_status_id_labels' => $kind === 'tickets' ? ($settings['ticket_status_labels'] ?? []) : [],
            'has_olas' => $kind === 'tickets' && in_array('ticket_service_levels', $settings['modules'], true)
                ? $this->hasOlas() : true,
            'can_edit' => in_array('inline', $settings['modules'], true) && $itemtype::canUpdate(),
            'labels' => Visuals::labels($kind, $settings),
            'dimensions' => Listing::DIMENSIONS[$kind],
            'groupable_columns' => $this->availableColumns($itemtype, array_keys(SearchOption::getCleanedOptions($itemtype))),
            'presets' => in_array('presets', $settings['modules'], true) ? $this->presetMenu($kind) : [],
            'scopes' => in_array('presets', $settings['modules'], true) ? Visuals::shareOptions() : [],
        ]);
    }

    #[Route('/list/{kind}/rows', name: 'rows', methods: ['GET'])]
    public function rows(Request $request, string $kind): JsonResponse
    {
        [$settings, $itemtype] = $this->context($kind);
        $modules = $settings['modules'];
        $filters = Listing::filters($request->query->all(), $itemtype);
        $levels = $this->levels($request->query->all('levels'));
        $projection = [];
        $preset_id = $request->query->getInt('preset');
        if ($preset_id > 0) {
            $this->requireModule($settings, 'presets');
            $preset = $this->preset($kind, $preset_id);
            $saved = json_decode($preset['settings'], true, 20, JSON_THROW_ON_ERROR);
            $filters = $saved['filters'];
            if ($request->query->has('sort')) {
                $filters['sort'] = $request->query->all('sort');
                $filters['order'] = $request->query->all('order');
            }
            $projection = $this->availableColumns($itemtype, $saved['columns']);
            if (!$request->query->has('levels')) {
                $levels = $saved['levels'];
            }
        }

        $requested_limit = $request->query->getInt('limit');
        $limit = $requested_limit > 0
            ? min($requested_limit, 9999999)
            : max(1, (int) ($_SESSION['glpilist_limit'] ?? 50));
        $start = intdiv(max(0, $request->query->getInt('start')), $limit) * $limit;
        $grouped = in_array('grouping', $modules, true) && $levels !== [];
        $data = Listing::search($itemtype, $filters, $projection, $start, $limit, $grouped);
        $total = (int) ($data['totalcount'] ?? 0);
        if (!$grouped && $total > 0 && $data['start'] >= $total) {
            $last = intdiv($total - 1, $limit) * $limit;
            $data = Listing::search($itemtype, $filters, $projection, $last, $limit);
        }
        if (!isset($data['totalcount'])) {
            return $this->json(['error' => 'GLPI no pudo cargar los resultados.'], 500);
        }
        $columns = Listing::columns($data['cols'] ?? [], $itemtype, Visuals::labels($kind, $settings)['header']);
        if ($projection) {
            $order = array_flip($projection);
            $columns = array_values(array_filter($columns, static fn($c) => $c['itemtype'] === $itemtype && isset($order[$c['id']])));
            usort($columns, static fn($a, $b) => $order[$a['id']] <=> $order[$b['id']]);
        }
        $choices = Listing::DIMENSIONS[$kind];
        foreach ($columns as $column) {
            if ($column['itemtype'] === $itemtype) {
                $choices['col:' . $column['id']] = $column['label'];
            }
        }
        $levels = in_array('grouping', $modules, true)
            ? array_values(array_intersect($levels, array_keys($choices))) : [];
        if ($grouped && $levels === []) {
            $grouped = false;
            $data = Listing::search($itemtype, $filters, $projection, $start, $limit);
            $total = (int) ($data['totalcount'] ?? 0);
            if ($total > 0 && $data['start'] >= $total) {
                $last = intdiv($total - 1, $limit) * $limit;
                $data = Listing::search($itemtype, $filters, $projection, $last, $limit);
            }
            if (!isset($data['totalcount'])) {
                return $this->json(['error' => 'GLPI no pudo cargar los resultados.'], 500);
            }
        }

        $rows = $data['rows'] ?? [];
        $stale = $kind === 'tickets' && in_array('stale', $modules, true) && $request->query->getString('follow_up') !== '0';
        $markers = $stale ? $this->staleMarkers($rows, $settings) : [];
        $editable = in_array('inline', $modules, true) && $itemtype::canUpdate();
        $edit_fields = $editable ? QuickEditController::COLUMNS[$kind] : [];
        $sort_ids = array_values((array) ($data['sort'] ?? []));
        $sort_orders = array_values((array) ($data['order'] ?? []));
        foreach ($columns as &$column) {
            $column['edit_field'] = $column['itemtype'] === $itemtype && empty($column['meta'])
                ? ($edit_fields[$column['id']] ?? null) : null;
            $column['can_sort'] = $column['itemtype'] === $itemtype && empty($column['meta'])
                && empty($column['searchopt']['nosort']);
            $column['sort_order'] = 'nosort';
            $column['sort_num'] = null;
            if ($column['can_sort']) {
                foreach ($sort_ids as $sort_index => $sort_id) {
                    if ((string) $sort_id === (string) $column['id']) {
                        $order = strtoupper((string) ($sort_orders[$sort_index] ?? 'ASC'));
                        $column['sort_order'] = $order === 'DESC' ? 'DESC' : 'ASC';
                        $column['sort_num'] = $sort_index + 1;
                        break;
                    }
                }
            }
        }
        unset($column);
        $values = $levels ? Listing::values($kind, $itemtype, $rows, $columns, $levels) : [];
        if ($kind === 'tickets' && isset($values['col:12'])) {
            $status_map = Visuals::ticketStatusReplacements($settings);
            if ($status_map !== []) {
                foreach ($values['col:12'] as &$choices_map) {
                    foreach ($choices_map as &$choice_label) {
                        $choice_label = $status_map[$choice_label] ?? $choice_label;
                    }
                }
                unset($choices_map, $choice_label);
            }
        }
        $html = TemplateRenderer::getInstance()->render('@glpivisuals/table.html.twig', [
            'columns' => $columns, 'itemtype' => $itemtype, 'items' => Listing::tree($rows, $levels, $values),
            'depth' => count($levels), 'stale' => $stale, 'markers' => $markers,
            'sort_count' => count($sort_ids),
            'selection' => $request->query->getString('selection') === '1'
                ? ['itemtype' => $itemtype, 'recursive' => (new $itemtype())->maybeRecursive()] : null,
        ]);
        return $this->json([
            'html' => $html, 'choices' => $choices, 'levels' => $levels,
            'sort' => $sort_ids, 'order' => $sort_orders,
            'pagination' => $grouped ? null : ['start' => $data['start'], 'limit' => $limit, 'total' => (int) $data['totalcount']],
            'classic_pager' => !$grouped && $data['totalcount'] > 0
                ? TemplateRenderer::getInstance()->render('components/pager.html.twig', [
                    'start' => $data['start'], 'limit' => $limit, 'count' => (int) $data['totalcount'],
                    'fluid_search' => true,
                ]) : null,
            'columns' => array_values(array_map(static fn($c) => (int) $c['id'], array_filter($columns, static fn($c) => $c['itemtype'] === $itemtype))),
        ]);
    }

    #[Route('/list/{kind}/presets', name: 'save_preset', methods: ['POST'])]
    public function savePreset(Request $request, string $kind): JsonResponse
    {
        global $DB;
        [$settings, $itemtype] = $this->context($kind);
        $this->requireModule($settings, 'presets');
        $body = $request->getPayload();
        $target_id = $body->getInt('target_preset');
        $owner = Session::getLoginUserID();
        if ($target_id > 0) {
            $target = $this->preset($kind, $target_id);
            if ((int) $target['users_id'] !== (int) $owner) {
                throw new AccessDeniedHttpException();
            }
        } else {
            $name = trim($body->getString('name'));
            $sharing = $body->getString('sharing', 'private');
            if ($name === '' || mb_strlen($name) > 100 || !array_key_exists($sharing, Visuals::shareOptions())) {
                throw new BadRequestHttpException('Nombre o destinatario no válido.');
            }
            [$scope, $scope_id] = array_pad(explode(':', $sharing, 2), 2, 0);
        }
        $source_id = $body->getInt('source_preset');
        $filters = $source_id > 0
            ? json_decode($this->preset($kind, $source_id)['settings'], true, 20, JSON_THROW_ON_ERROR)['filters']
            : Listing::filters($request->query->all(), $itemtype);
        $snapshot = json_encode([
            'filters' => $filters,
            'columns' => $this->availableColumns($itemtype, array_slice($body->all('columns'), 0, 100)),
            'levels' => $this->levels($body->all('levels')),
        ], JSON_THROW_ON_ERROR);
        if (strlen($snapshot) > 32768) {
            throw new BadRequestHttpException('La vista excede el tamaño máximo.');
        }
        if ($target_id > 0) {
            if (!$DB->update(Visuals::PRESETS, ['settings' => $snapshot], [
                'id' => $target_id, 'users_id' => $owner, 'entities_id' => Visuals::entity(), 'kind' => $kind,
            ])) {
                return $this->json(['error' => 'No se pudo actualizar la vista.'], 500);
            }
            return $this->json(['id' => $target_id, 'presets' => $this->presetMenu($kind)]);
        }
        $DB->insert(Visuals::PRESETS, [
            'users_id' => $owner, 'entities_id' => Visuals::entity(),
            'scope' => $scope, 'scope_id' => (int) $scope_id, 'kind' => $kind, 'name' => $name, 'settings' => $snapshot,
        ]);
        return $this->json(['id' => $DB->insertId(), 'presets' => $this->presetMenu($kind)], 201);
    }

    #[Route('/list/{kind}/presets/{id}', name: 'delete_preset', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function deletePreset(string $kind, int $id): JsonResponse
    {
        global $DB;
        [$settings] = $this->context($kind);
        $this->requireModule($settings, 'presets');
        $preset = $this->preset($kind, $id);
        if ((int) $preset['users_id'] !== (int) Session::getLoginUserID()) {
            throw new AccessDeniedHttpException();
        }
        $DB->delete(Visuals::PRESETS, ['id' => $id, 'users_id' => Session::getLoginUserID()]);
        return $this->json(['presets' => $this->presetMenu($kind)]);
    }

    private function context(string $kind): array
    {
        Session::checkCentralAccess();
        $settings = Visuals::settings();
        $type = Visuals::itemtype($kind, $settings);
        $type::checkReAuthenticationOrRedirect();
        return [$settings, $type];
    }

    private function requireModule(array $settings, string $name): void
    {
        if (!in_array($name, $settings['modules'], true)) {
            throw new AccessDeniedHttpException();
        }
    }

    private function levels(array $levels): array
    {
        $result = [];
        foreach (array_slice($levels, 0, 3) as $level) {
            if (!is_string($level) || $level === '') {
                break;
            }
            if (preg_match('/^(?:[a-z_]+|col:[0-9]+)$/D', $level) && !in_array($level, $result, true)) {
                $result[] = $level;
            }
        }
        return $result;
    }

    private function availableColumns(string $itemtype, array $columns): array
    {
        $options = SearchOption::getCleanedOptions($itemtype);
        $result = [];
        foreach ($columns as $id) {
            if (!is_scalar($id) || !ctype_digit((string) $id)) {
                continue;
            }
            $id = (int) $id;
            $option = $options[$id] ?? null;
            if ($option && empty($option['nodisplay'])
                && !preg_match('/password|passwd|secret|token|private_key|api_key/i', (string) ($option['field'] ?? ''))
            ) {
                $result[$id] = $id;
            }
        }
        return array_values($result);
    }

    private function preset(string $kind, int $id): array
    {
        foreach (Visuals::visiblePresets($kind) as $preset) {
            if ((int) $preset['id'] === $id) {
                return $preset;
            }
        }
        throw new AccessDeniedHttpException();
    }

    private function presetMenu(string $kind): array
    {
        return array_map(static fn(array $row): array => [
            'id' => (int) $row['id'], 'name' => $row['name'], 'scope' => $row['scope'],
            'owner' => (int) $row['users_id'] === (int) Session::getLoginUserID(),
        ], Visuals::visiblePresets($kind));
    }

    private function staleMarkers(array $rows, array $settings): array
    {
        global $DB;
        $markers = [];
        $now = time();
        foreach (array_chunk(array_column($rows, 'id'), 500) as $ids) {
            foreach ($DB->request([
                'SELECT' => ['id', 'status', 'date_mod', 'date_creation', 'date'],
                'FROM' => Ticket::getTable(), 'WHERE' => ['id' => $ids],
            ]) as $ticket) {
                $date = strtotime((string) ($ticket['date_mod'] ?? $ticket['date_creation'] ?? $ticket['date']));
                $days = $date === false ? null : max(0, (int) floor(($now - $date) / 86400));
                $status = (int) $ticket['status'];
                $pending = $status === Ticket::WAITING;
                $threshold = $pending ? $settings['pending_days'] : $settings['stale_days'];
                $overdue = $days !== null && $days >= $threshold && !in_array($status, [Ticket::SOLVED, Ticket::CLOSED], true);
                $markers[(int) $ticket['id']] = [
                    'days' => $days,
                    'level' => $overdue ? ($pending ? 'waiting' : 'overdue') : 'normal',
                ];
            }
        }
        return $markers;
    }

    private function approvalColumns(): array
    {
        $columns = [];
        $ticket_table = Ticket::getTable();
        $validation_table = TicketValidation::getTable();
        foreach (SearchOption::getCleanedOptions(Ticket::class) as $id => $option) {
            if (!is_int($id)) {
                continue;
            }
            $table = $option['table'] ?? '';
            $field = $option['field'] ?? '';
            if (($table === $ticket_table && $field === 'global_validation')
                || ($table === $validation_table && $field === 'status')
            ) {
                $columns[] = $id;
            }
        }
        return $columns ?: [52, 55];
    }

    private function hasOlas(): bool
    {
        global $DB;
        $table = OLA::getTable();
        if (!$DB->tableExists($table)) {
            return false;
        }
        $row = $DB->request([
            'COUNT' => 'total',
            'FROM' => $table,
            'WHERE' => getEntitiesRestrictCriteria($table, '', Visuals::entity(), true),
        ])->current();
        return (int) ($row['total'] ?? 0) > 0;
    }

    private function json(array $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, ['Cache-Control' => 'no-store']);
    }
}
