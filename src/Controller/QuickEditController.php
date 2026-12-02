<?php

namespace GlpiPlugin\Glpivisuals\Controller;

use Auth;
use AutoUpdateSystem;
use CommonDBTM;
use CommonITILActor;
use Computer;
use ComputerModel;
use ComputerType;
use DateTimeImmutable;
use Glpi\DependencyInjection\PublicService;
use Glpi\Exception\Http\AccessDeniedHttpException;
use GlpiPlugin\Accounts\Account;
use GlpiPlugin\Accounts\AccountState;
use GlpiPlugin\Accounts\AccountType;
use GlpiPlugin\Glpivisuals\Visuals;
use Group;
use ITILCategory;
use Location;
use Manufacturer;
use Network;
use ObjectLock;
use Phone;
use PhoneModel;
use PhonePowerSupply;
use PhoneType;
use Profile_User;
use RequestType;
use Session;
use SLM;
use State;
use Supplier;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Ticket;
use User;
use UserCategory;
use UserTitle;

final class QuickEditController implements PublicService
{
    public const COLUMNS = [
        'tickets' => [
            1 => 'name', 3 => 'priority', 4 => 'requester', 5 => 'technician', 6 => 'supplier',
            7 => 'itilcategories_id', 8 => 'group_assign', 9 => 'requesttypes_id', 10 => 'urgency',
            11 => 'impact', 12 => 'status', 14 => 'type', 15 => 'date', 16 => 'closedate',
            17 => 'solvedate', 18 => 'time_to_resolve', 45 => 'actiontime', 65 => 'group_observer',
            66 => 'observer', 71 => 'group_requester', 83 => 'locations_id', 87 => 'externalid',
            155 => 'time_to_own',
        ],
        'computers' => [
            1 => 'name', 3 => 'locations_id', 4 => 'computertypes_id', 5 => 'serial', 6 => 'otherserial',
            7 => 'contact', 8 => 'contact_num', 16 => 'comment', 23 => 'manufacturers_id', 24 => 'users_id_tech',
            31 => 'states_id', 32 => 'networks_id', 40 => 'computermodels_id',
            42 => 'autoupdatesystems_id', 47 => 'uuid', 70 => 'users_id',
        ],
        'phones' => [
            1 => 'name', 3 => 'locations_id', 4 => 'phonetypes_id', 5 => 'serial', 6 => 'otherserial',
            7 => 'contact', 8 => 'contact_num', 9 => 'number_line', 11 => 'brand', 16 => 'comment',
            23 => 'manufacturers_id', 24 => 'users_id_tech', 31 => 'states_id', 40 => 'phonemodels_id',
            42 => 'phonepowersupplies_id', 43 => 'have_headset', 44 => 'have_hp', 47 => 'uuid',
            70 => 'users_id', 72 => 'autoupdatesystems_id',
        ],
        'users' => [
            1 => 'name', 3 => 'locations_id', 6 => 'phone', 8 => 'is_active',
            9 => 'firstname', 10 => 'phone2', 11 => 'mobile', 16 => 'comment',
            22 => 'registration_number', 34 => 'realname', 62 => 'begin_date', 63 => 'end_date',
            81 => 'usertitles_id', 82 => 'usercategories_id', 99 => 'users_id_supervisor', 122 => 'middlename',
        ],
        'accounts' => [
            1 => 'name', 2 => 'plugin_accounts_accounttypes_id', 3 => 'locations_id', 4 => 'login',
            5 => 'date_creation', 6 => 'date_expiration', 7 => 'comment', 9 => 'others',
            10 => 'plugin_accounts_accountstates_id',
        ],
    ];

    private const METADATA_DROPDOWNS = [
        'computermodels_id' => ComputerModel::class,
        'computertypes_id' => ComputerType::class,
        'phonemodels_id' => PhoneModel::class,
        'phonetypes_id' => PhoneType::class,
        'phonepowersupplies_id' => PhonePowerSupply::class,
        'manufacturers_id' => Manufacturer::class,
        'networks_id' => Network::class,
        'autoupdatesystems_id' => AutoUpdateSystem::class,
        'usertitles_id' => UserTitle::class,
        'usercategories_id' => UserCategory::class,
        'plugin_accounts_accounttypes_id' => AccountType::class,
        'plugin_accounts_accountstates_id' => AccountState::class,
    ];

    private const ACTORS = [
        'requester' => [User::class, CommonITILActor::REQUESTER, 'Solicitante'],
        'technician' => [User::class, CommonITILActor::ASSIGN, 'Técnico'],
        'observer' => [User::class, CommonITILActor::OBSERVER, 'Observador'],
        'group_requester' => [Group::class, CommonITILActor::REQUESTER, 'Grupo solicitante'],
        'group_assign' => [Group::class, CommonITILActor::ASSIGN, 'Grupo asignado'],
        'group_observer' => [Group::class, CommonITILActor::OBSERVER, 'Grupo observador'],
        'supplier' => [Supplier::class, CommonITILActor::ASSIGN, 'Proveedor'],
    ];

    #[Route('/list/{kind}/edit/{id}', name: 'edit', requirements: ['id' => '\d+'], methods: ['GET', 'POST'])]
    public function __invoke(Request $request, string $kind, int $id): JsonResponse
    {
        Session::checkCentralAccess();
        $settings = Visuals::settings();
        $class = Visuals::itemtype($kind, $settings);
        $class::checkReAuthenticationOrRedirect();
        if (!in_array('inline', $settings['modules'], true) || !isset(self::COLUMNS[$kind])) {
            throw new AccessDeniedHttpException();
        }

        $item = new $class();
        if (!$item->can($id, READ) || !$item->can($id, UPDATE) || $item->isDeleted()) {
            throw new AccessDeniedHttpException();
        }
        $lock = ObjectLock::isLocked($class, $id);
        if ($lock && (int) $lock->fields['users_id'] !== (int) Session::getLoginUserID()) {
            throw new AccessDeniedHttpException();
        }
        if ($item instanceof Ticket && !Session::haveRight(Ticket::$rightname, UPDATE)) {
            throw new AccessDeniedHttpException();
        }

        $write = $request->isMethod('POST');
        $payload = $write ? $request->getPayload() : $request->query;
        $field = $payload->getString('field');
        $editor = in_array($field, self::COLUMNS[$kind], true) ? $this->editor($item, $field) : null;
        if (!$write) {
            return $this->json(['fields' => $editor === null ? [] : [$field => $editor]]);
        }
        $value = $editor === null ? null : $this->parseValue($editor, $payload->getString('value'));
        if ($value === null) {
            return $this->json(['error' => 'Ese valor ya no está disponible.'], 422);
        }
        if ($item instanceof Ticket && isset(self::ACTORS[$field])) {
            return $this->saveActor($item, $field, $value);
        }
        if (!$item->canMassiveAction('update', $field, $value)
            || !$item->update(['id' => $id, $field => $value]) || !$item->getFromDB($id)
        ) {
            return $this->json(['error' => 'GLPI no pudo guardar el cambio.'], 409);
        }
        $stored = (string) $item->fields[$field];
        if (($editor['type'] ?? null) === 'date') {
            $stored = substr($stored, 0, 10);
        }
        return $stored === (string) $value ? $this->json(['saved' => true])
            : $this->json(['error' => 'GLPI aplicó sus reglas y el valor solicitado no quedó guardado.'], 409);
    }

    private function editor(CommonDBTM $item, string $field): ?array
    {
        global $CFG_GLPI;
        $entity = (int) $item->fields['entities_id'];
        $value = $item->fields[$field] ?? null;
        $mandatory = false;
        if ($item instanceof Ticket) {
            $template = $item->getITILTemplateFromInput();
            $template_field = $field;
            if (isset(self::ACTORS[$field])) {
                [$actor_class, $role] = self::ACTORS[$field];
                $template_field = '_' . getForeignKeyFieldForItemType($actor_class) . '_' . Ticket::getActorFieldNameType($role);
            }
            if ($template && ($template->isHiddenField($template_field) || $template->isReadonlyField($template_field))) {
                return null;
            }
            $mandatory = $template?->isMandatoryField($template_field) ?? false;
            if (isset(self::ACTORS[$field])) {
                return $this->actorEditor($item, $field, $mandatory);
            }
            switch ($field) {
                case 'name':
                case 'externalid':
                    return ['type' => 'text', 'value' => (string) $value, 'max_length' => 255, 'allow_empty' => $field !== 'name' && !$mandatory];
                case 'actiontime':
                    $seconds = (int) $value;
                    return [
                        'type' => 'duration',
                        'label' => 'Duración total (horas:minutos:segundos)',
                        'value' => sprintf('%d:%02d:%02d', intdiv($seconds, 3600), intdiv($seconds % 3600, 60), $seconds % 60),
                    ];
                case 'date':
                case 'closedate':
                case 'solvedate':
                case 'time_to_own':
                case 'time_to_resolve':
                    if (($field === 'closedate' && !$item->isClosed()) || ($field === 'solvedate' && !$item->isSolved(true))) {
                        return null;
                    }
                    if (in_array($field, ['time_to_own', 'time_to_resolve'], true)) {
                        $sla_field = $field === 'time_to_own' ? 'slas_id_tto' : 'slas_id_ttr';
                        if (!Session::haveRight(SLM::$rightname, SLM::RIGHT_ASSIGN)
                            || $template?->isReadonlyField($sla_field)
                            || (int) $item->fields[$sla_field] > 0
                        ) {
                            return null;
                        }
                    }
                    return ['type' => 'datetime-local', 'value' => str_replace(' ', 'T', (string) $value)];
                case 'status':
                    $options = Ticket::getAllowedStatusArray((int) $value);
                    if (!empty($template?->fields['id'])) {
                        $options = array_intersect_key($options, array_flip([...(array) $template->fields['allowed_statuses'], (int) $value]));
                    }
                    // Resolution and closure can require GLPI's solution form.
                    unset($options[Ticket::SOLVED], $options[Ticket::CLOSED]);
                    $custom_statuses = Visuals::settings()['ticket_status_labels'] ?? [];
                    foreach ($options as $status_id => $status_label) {
                        $custom = trim((string) ($custom_statuses[$status_id] ?? ''));
                        if ($custom !== '') {
                            $options[$status_id] = $custom;
                        }
                    }
                    return ['value' => (int) $value, 'options' => $options];
                case 'itilcategories_id':
                    $visibility = (int) $item->fields['type'] === Ticket::INCIDENT_TYPE ? 'is_incident' : 'is_request';
                    $category = ITILCategory::getTable();
                    $options = $this->dropdown($category, 'completename', [
                        getEntitiesRestrictCriteria($category, '', $entity, true), $visibility => 1,
                    ], !$mandatory);
                    return ['value' => (int) $value, 'options' => $options];
                case 'requesttypes_id':
                    return ['value' => (int) $value, 'options' => $this->dropdown(
                        RequestType::getTable(), 'name', ['is_active' => 1, 'is_ticketheader' => 1], !$mandatory
                    )];
                case 'type':
                    $options = Ticket::getTypes();
                    $category = new ITILCategory();
                    if ($category->getFromDB((int) $item->fields['itilcategories_id'])) {
                        if (!$category->fields['is_incident']) {
                            unset($options[Ticket::INCIDENT_TYPE]);
                        }
                        if (!$category->fields['is_request']) {
                            unset($options[Ticket::DEMAND_TYPE]);
                        }
                    }
                    return ['value' => (int) $value, 'options' => $options];
                case 'priority':
                    if (!Session::haveRight(Ticket::$rightname, Ticket::CHANGEPRIORITY)) {
                        return null;
                    }
                    $options = [];
                    foreach (range(1, 6) as $priority) {
                        $options[$priority] = Ticket::getPriorityName($priority);
                    }
                    return ['value' => (int) $value, 'options' => $options];
                case 'urgency':
                case 'impact':
                    $options = [];
                    for ($level = 1; $level <= 5; $level++) {
                        if ($CFG_GLPI[$field . '_mask'] & (1 << $level)) {
                            $options[$level] = $field === 'urgency' ? Ticket::getUrgencyName($level) : Ticket::getImpactName($level);
                        }
                    }
                    return ['value' => (int) $value, 'options' => $options];
            }
        } else {
            return $this->metadataEditor($item, $field);
        }
        if ($field === 'locations_id') {
            $location = Location::getTable();
            $options = $this->dropdown($location, 'completename', getEntitiesRestrictCriteria($location, '', $entity, true), !$mandatory);
            return ['value' => (int) $value, 'options' => $options];
        }
        return null;
    }

    private function metadataEditor(CommonDBTM $item, string $field): ?array
    {
        global $CFG_GLPI;

        $entity = (int) ($item->fields['entities_id'] ?? 0);
        if ($item instanceof User) {
            if ($item->getID() === (int) ($CFG_GLPI['system_user'] ?? 0)) {
                return null;
            }
            if (in_array($field, ['name', 'realname', 'firstname', 'middlename'], true)
                && (int) $item->fields['authtype'] !== Auth::DB_GLPI
            ) {
                return null;
            }
            if (in_array($field, ['name', 'is_active', 'begin_date', 'end_date', 'users_id_supervisor'], true)
                && !$item->currentUserHaveMoreRightThan($item->getID())
            ) {
                return null;
            }
        }
        if (!array_key_exists($field, $item->fields)) {
            return null;
        }
        $value = $item->fields[$field];

        if (isset(self::METADATA_DROPDOWNS[$field])) {
            $class = self::METADATA_DROPDOWNS[$field];
            $table = $class::getTable();
            $criteria = $item instanceof Account ? getEntitiesRestrictCriteria($table, '', $entity, true) : [];
            return ['value' => (int) $value, 'options' => $this->dropdown($table, 'name', $criteria, true)];
        }
        if ($field === 'locations_id') {
            $table = Location::getTable();
            if ($item instanceof User) {
                $entity = array_values(array_filter(
                    Profile_User::getUserEntities($item->getID()),
                    static fn ($id) => Session::haveAccessToEntity($id)
                ));
                if ($entity === []) {
                    $entity = Session::getActiveEntities();
                }
            }
            return [
                'value' => (int) $value,
                'options' => $this->dropdown($table, 'completename', getEntitiesRestrictCriteria($table, '', $entity, true), true),
            ];
        }
        if (($item instanceof Computer || $item instanceof Phone) && $field === 'states_id') {
            global $DB;
            $state = State::getTable();
            $criteria = $item->getStateVisibilityCriteria();
            $criteria['WHERE'] ??= [];
            $criteria['WHERE'][] = getEntitiesRestrictCriteria($state, '', $entity, true);
            $states = [0 => __('None')];
            foreach ($DB->request([
                'SELECT' => ["$state.id", "$state.completename"], 'FROM' => $state, 'ORDER' => "$state.completename",
            ] + $criteria) as $row) {
                $states[(int) $row['id']] = $row['completename'];
            }
            return ['value' => (int) $value, 'options' => $states];
        }
        if (in_array($field, ['users_id', 'users_id_tech', 'users_id_supervisor'], true)) {
            $right = $field === 'users_id_tech' ? 'own_ticket' : 'all';
            $used = $field === 'users_id_supervisor' ? [$item->getID()] : [];
            $entities = $field === 'users_id_supervisor' ? Session::getActiveEntities() : $entity;
            $options = [0 => __('None')];
            if ($entities !== []) {
                foreach (User::getSqlSearchResult(false, $right, $entities, used: $used) as $user) {
                    $options[(int) $user['id']] = formatUserName($user['id'], $user['name'], $user['realname'], $user['firstname']);
                }
            }
            return ['value' => (int) $value, 'options' => $options];
        }
        return match ($field) {
            'comment' => ['type' => 'textarea', 'value' => (string) $value, 'max_length' => 65535, 'allow_empty' => true],
            'date_creation', 'date_expiration' => ['type' => 'date', 'value' => substr((string) $value, 0, 10), 'allow_empty' => true],
            'begin_date', 'end_date' => ['type' => 'datetime-local', 'value' => str_replace(' ', 'T', (string) $value), 'allow_empty' => true],
            'is_active', 'have_headset', 'have_hp' => ['value' => (int) $value, 'options' => [0 => __('No'), 1 => __('Yes')]],
            'name', 'serial', 'otherserial', 'contact', 'contact_num', 'uuid', 'brand', 'number_line',
            'realname', 'firstname', 'middlename', 'phone', 'phone2', 'mobile', 'registration_number', 'login', 'others' =>
                ['type' => 'text', 'value' => (string) $value, 'max_length' => 255, 'allow_empty' => $field !== 'name'],
            default => null,
        };
    }

    private function dropdown(string $table, string $name, array $where, bool $include_empty = false): array
    {
        global $DB;
        $options = $include_empty ? [0 => __('None')] : [];
        foreach ($DB->request([
            'SELECT' => ['id', $name], 'FROM' => $table, 'ORDER' => $name,
        ] + ($where === [] ? [] : ['WHERE' => $where])) as $row) {
            $options[(int) $row['id']] = $row[$name];
        }
        return $options;
    }

    private function actorEditor(Ticket $ticket, string $field, bool $mandatory): ?array
    {
        [$class, $role, $label] = self::ACTORS[$field];
        if ($role === CommonITILActor::ASSIGN ? !$ticket->canAssign() : !$ticket->canAdminActors()) {
            return null;
        }
        $entity = (int) $ticket->fields['entities_id'];
        $role_actors = $ticket->getActorsForType($role);
        $current = array_filter($role_actors, static fn(array $actor): bool => $actor['itemtype'] === $class);
        $used = array_column($current, 'items_id');
        if ($class === User::class) {
            $candidates = [];
            $right = $role === CommonITILActor::ASSIGN ? 'own_ticket' : 'all';
            foreach (User::getSqlSearchResult(false, $right, $entity, used: array_map('intval', $used)) as $user) {
                $candidates[(int) $user['id']] = formatUserName($user['id'], $user['name'], $user['realname'], $user['firstname']);
            }
        } else {
            $table = $class::getTable();
            $criteria = getEntitiesRestrictCriteria($table, '', $entity, true);
            if ($class === Group::class) {
                $flag = match ($role) {
                    CommonITILActor::REQUESTER => 'is_requester',
                    CommonITILActor::OBSERVER => 'is_watcher',
                    CommonITILActor::ASSIGN => 'is_assign',
                };
                $criteria[$flag] = 1;
            }
            $candidates = array_diff_key($this->dropdown($table, $class === Group::class ? 'completename' : 'name', $criteria), array_flip($used));
        }
        $options = [];
        if (!$mandatory || count($current) > 1) {
            $relation = $ticket->getActorObjectForItem($class);
            foreach ($current as $actor) {
                if ($relation->can((int) $actor['id'], DELETE)) {
                    $options[-(int) $actor['id']] = 'Quitar: ' . ($actor['text'] ?? $actor['items_id']);
                }
            }
        }
        foreach ($candidates as $id => $name) {
            $options[$id] = 'Añadir: ' . $name;
        }
        return ['label' => $label, 'value' => 0, 'options' => $options];
    }

    private function saveActor(Ticket $ticket, string $field, int $value): JsonResponse
    {
        [$class, $role] = self::ACTORS[$field];
        $relation = $ticket->getActorObjectForItem($class);
        if ($value < 0) {
            $saved = $relation->can(-$value, DELETE) && $relation->delete(['id' => -$value]);
        } else {
            $key = $relation->getActorForeignKey();
            $actor = [
                $relation::getItilObjectForeignKey() => $ticket->getID(),
                $key => $value,
                'type' => $role,
            ];
            $actor_type = '_itil_' . Ticket::getActorFieldNameType($role);
            $saved = $relation->can(-1, CREATE, $actor) && $ticket->update([
                'id' => $ticket->getID(),
                $actor_type => ['_type' => strtolower($class), $key => $value],
            ]);
            if ($saved) {
                $updated = new Ticket();
                $saved = $updated->getFromDB($ticket->getID()) && array_any(
                    $updated->getActorsForType($role),
                    static fn(array $actor): bool => $actor['itemtype'] === $class && (int) $actor['items_id'] === $value
                );
            }
        }
        return $saved ? $this->json(['saved' => true])
            : $this->json(['error' => 'GLPI no pudo actualizar los actores de la solicitud.'], 409);
    }

    private function parseValue(array $editor, string $value): int|string|null
    {
        switch ($editor['type'] ?? 'select') {
            case 'text':
                $value = trim($value);
                return ($value !== '' || !empty($editor['allow_empty'])) && mb_strlen($value) <= $editor['max_length'] ? $value : null;
            case 'textarea':
                return strlen($value) <= $editor['max_length'] ? $value : null;
            case 'date':
                if ($value === '' && !empty($editor['allow_empty'])) {
                    return '';
                }
                $date = preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value) ? DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
                return $date && $date->format('Y-m-d') === $value ? $value : null;
            case 'duration':
                if (!preg_match('/^([0-9]{1,6}):([0-5][0-9]):([0-5][0-9])$/D', $value, $units)) {
                    return null;
                }
                $seconds = (int) $units[1] * 3600 + (int) $units[2] * 60 + (int) $units[3];
                return $seconds <= 2147483647 ? $seconds : null;
            case 'datetime-local':
                if ($value === '' && !empty($editor['allow_empty'])) {
                    return '';
                }
                if (!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/D', $value)) {
                    return null;
                }
                if (strlen($value) === 16) {
                    $value .= ':00';
                }
                $date = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s', $value);
                return $date && $date->format('Y-m-d\TH:i:s') === $value ? $date->format('Y-m-d H:i:s') : null;
            case 'select':
                return preg_match('/^-?\d+$/D', $value) && isset($editor['options'][(int) $value]) ? (int) $value : null;
            default:
                return null;
        }
    }

    private function json(array $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, ['Cache-Control' => 'no-store']);
    }
}
