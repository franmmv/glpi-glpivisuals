<?php

use Glpi\Plugin\Hooks;

function plugin_init_glpivisuals(): void
{
    global $PLUGIN_HOOKS;
    $PLUGIN_HOOKS[Hooks::ADD_JAVASCRIPT]['glpivisuals'] = ['js/visuals.js', 'js/aliases.js'];
    $PLUGIN_HOOKS[Hooks::ADD_CSS]['glpivisuals'] = 'css/visuals.css';
    $PLUGIN_HOOKS[Hooks::CONFIG_PAGE]['glpivisuals'] = 'settings';
}

function plugin_version_glpivisuals(): array
{
    return [
        'name' => 'GLPI Visuals',
        'version' => '1.0.51',
        'author' => 'Fran M.',
        'license' => 'GPL-3.0-or-later',
        'requirements' => ['glpi' => ['min' => '12.0.2', 'max' => '13.0.0']],
    ];
}
