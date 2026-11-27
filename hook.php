<?php

use GlpiPlugin\Glpivisuals\Visuals;

function plugin_glpivisuals_install(): bool
{
    global $DB;

    $table = Visuals::PRESETS;
    if (!$DB->tableExists($table)) {
        $sql = <<<'SQL'
            CREATE TABLE %s (
              `id` int unsigned NOT NULL AUTO_INCREMENT,
              `users_id` int unsigned NOT NULL,
              `entities_id` int unsigned NOT NULL,
              `scope` varchar(10) NOT NULL,
              `scope_id` int unsigned NOT NULL DEFAULT 0,
              `kind` varchar(15) NOT NULL,
              `name` varchar(100) NOT NULL,
              `settings` mediumtext NOT NULL,
              PRIMARY KEY (`id`),
              KEY `scope_lookup` (`kind`, `entities_id`, `scope`, `scope_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            SQL;
        $DB->doQuery(sprintf($sql, $DB::quoteName($table)));
    }
    return $DB->tableExists($table);
}

function plugin_glpivisuals_uninstall(): bool
{
    global $DB;
    $DB->dropTable(Visuals::PRESETS, true);
    Config::deleteConfigurationValues(Visuals::CONTEXT, ['settings']);
    return !$DB->tableExists(Visuals::PRESETS);
}
