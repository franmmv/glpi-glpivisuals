<?php

namespace GlpiPlugin\Glpivisuals\Controller;

use Config;
use Entity;
use Glpi\Application\View\TemplateRenderer;
use Glpi\DependencyInjection\PublicService;
use Glpi\Exception\Http\AccessDeniedHttpException;
use Glpi\Search\SearchOption;
use GlpiPlugin\Glpivisuals\Visuals;
use Html;
use JsonException;
use Profile;
use Session;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class SettingsController implements PublicService
{
    #[Route('/settings', name: 'settings', methods: ['GET', 'POST'])]
    public function __invoke(Request $request): Response
    {
        Session::checkCentralAccess();
        Session::checkRight('config', $request->isMethod('POST') ? UPDATE : READ);
        Config::checkReAuthenticationOrRedirect();
        if ($request->isMethod('POST')) {
            try {
                $rules = json_decode($request->request->getString('rules'), true, 8, JSON_THROW_ON_ERROR);
                if (!is_array($rules) || !array_is_list($rules) || count($rules) > 300) {
                    throw new JsonException('Se esperaba una lista de hasta 300 reglas.');
                }
                foreach ($rules as $rule) {
                    if (!is_array($rule) || !is_string($rule['list'] ?? null) || !isset(Visuals::LISTS[$rule['list']])
                        || !in_array($rule['target'] ?? null, ['header', 'field'], true)
                        || !is_string($rule['key'] ?? null) || !preg_match('/^[\w\[\]-]{1,80}$/D', $rule['key'])
                        || !is_string($rule['label'] ?? null) || trim($rule['label']) === '' || mb_strlen($rule['label']) > 160
                        || (array_key_exists('entity', $rule) && (!is_int($rule['entity']) || $rule['entity'] < 0))
                        || (array_key_exists('profile', $rule) && (!is_int($rule['profile']) || $rule['profile'] < 1))
                    ) {
                        throw new JsonException('Hay una regla de etiquetas no válida.');
                    }
                }
                $computer_icons = array_intersect_key($request->request->all('computer_type_icons'), Visuals::computerTypes());
                $computer_icons = array_filter($computer_icons, static fn($icon) => is_string($icon) && isset(Visuals::COMPUTER_ICONS[$icon]));
                $phone_icons = array_intersect_key($request->request->all('phone_type_icons'), Visuals::phoneTypes());
                $phone_icons = array_filter($phone_icons, static fn($icon) => is_string($icon) && isset(Visuals::PHONE_ICONS[$icon]));
                $status_labels = [];
                foreach (array_intersect_key($request->request->all('ticket_status_labels'), Visuals::ticketStatuses()) as $id => $label) {
                    if (is_string($label)) {
                        $label = trim($label);
                        if ($label !== '') {
                            $status_labels[(int) $id] = mb_substr($label, 0, 80);
                        }
                    }
                }
                Config::setConfigurationValues(Visuals::CONTEXT, ['settings' => json_encode([
                    'lists' => array_values(array_intersect(array_keys(Visuals::LISTS), $request->request->all('lists'))),
                    'modules' => array_values(array_intersect(array_keys(Visuals::MODULES), $request->request->all('modules'))),
                    'stale_days' => min(365, max(1, $request->request->getInt('stale_days', 7))),
                    'pending_days' => min(365, max(1, $request->request->getInt('pending_days', 3))),
                    'rules' => $rules,
                    'computer_type_icons' => $computer_icons,
                    'phone_type_icons' => $phone_icons,
                    'ticket_status_labels' => $status_labels,
                    'group_toggle_icon' => $request->request->getBoolean('group_toggle_icon'),
                    'dark_table_header' => $request->request->getBoolean('dark_table_header'),
                ], JSON_THROW_ON_ERROR)]);
                Session::addMessageAfterRedirect('Configuración de GLPI Visuals guardada.');
            } catch (JsonException $e) {
                Session::addMessageAfterRedirect('No se guardó la configuración. Revisa las reglas de etiquetas.', false, ERROR);
            }
            return new RedirectResponse($request->getBaseUrl() . $request->getPathInfo(), 303);
        }

        Html::header('GLPI Visuals', $request->getRequestUri(), 'config', 'plugin');
        TemplateRenderer::getInstance()->display('@glpivisuals/settings.html.twig', [
            'kinds' => Visuals::LISTS, 'modules' => Visuals::MODULES, 'settings' => Visuals::settings(),
            'editable' => Session::haveRight('config', UPDATE),
            'alias_catalog' => $this->aliasCatalog(),
            'computer_types' => Visuals::computerTypes(), 'computer_icons' => Visuals::COMPUTER_ICONS,
            'phone_types' => Visuals::phoneTypes(), 'phone_icons' => Visuals::PHONE_ICONS,
            'ticket_statuses' => Visuals::ticketStatuses(),
        ]);
        Html::footer();
        return new Response();
    }

    private function aliasCatalog(): array
    {
        global $DB;
        $catalog = ['lists' => [], 'entities' => [], 'profiles' => []];
        $sensitive_field = '/password|passwd|secret|token|private_key|api_key/i';
        foreach (Visuals::LISTS as $kind => $name) {
            try {
                $class = Visuals::itemtype($kind, ['lists' => array_keys(Visuals::LISTS)]);
            } catch (AccessDeniedHttpException) {
                continue;
            }
            $table = $class::getTable();
            $headers = $fields = [];
            $field_names = [];
            foreach (SearchOption::getCleanedOptions($class) as $id => $option) {
                if (!is_int($id) || empty($option['name'])) {
                    continue;
                }
                if (empty($option['nodisplay']) && !preg_match($sensitive_field, $option['field'] ?? '')) {
                    $headers[$id] = $option['name'];
                }
                if (($option['table'] ?? null) === $table && isset($option['field'])) {
                    $field_names[$option['field']] ??= $option['name'];
                }
                if (!empty($option['linkfield'])) {
                    $field_names[$option['linkfield']] ??= $option['name'];
                }
            }
            foreach (array_keys($DB->listFields($table)) as $field) {
                if (!preg_match($sensitive_field, $field)) {
                    $fields[$field] = $field_names[$field] ?? $field;
                }
            }
            $catalog['lists'][$kind] = ['label' => $name, 'header' => $headers, 'field' => $fields];
        }
        $entity_ids = Session::getActiveEntities();
        if ($entity_ids) {
            foreach ($DB->request([
                'SELECT' => ['id', 'completename'], 'FROM' => Entity::getTable(), 'WHERE' => ['id' => $entity_ids],
            ]) as $entity) {
                $catalog['entities'][$entity['id']] = $entity['completename'];
            }
        }
        if (Profile::canView()) {
            foreach ($DB->request(['SELECT' => ['id', 'name'], 'FROM' => Profile::getTable()]) as $profile) {
                $catalog['profiles'][$profile['id']] = $profile['name'];
            }
        }
        return $catalog;
    }
}
