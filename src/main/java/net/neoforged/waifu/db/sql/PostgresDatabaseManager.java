package net.neoforged.waifu.db.sql;

import net.neoforged.waifu.db.DatabaseManager;
import net.neoforged.waifu.db.DatabaseSearchHelper;
import net.neoforged.waifu.db.IndexDatabase;
import net.neoforged.waifu.platform.ModLoader;
import net.neoforged.waifu.util.Utils;
import org.jdbi.v3.core.ConnectionFactory;
import org.jdbi.v3.core.Jdbi;
import org.jdbi.v3.core.statement.SqlLogger;
import org.jdbi.v3.core.statement.StatementContext;
import org.jdbi.v3.postgres.PostgresPlugin;
import org.jdbi.v3.sqlobject.SqlObjectPlugin;
import org.postgresql.ds.PGSimpleDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.function.Consumer;

public class PostgresDatabaseManager implements DatabaseManager {
    private static final Logger LOGGER = LoggerFactory.getLogger(PostgresDatabaseManager.class);

    private final String url;
    private final Properties baseProperties;

    private final ConnectionFactory baseConnection;

    public PostgresDatabaseManager(String url, String username, String password) {
        this.url = url;

        baseProperties = new Properties();
        baseProperties.put("user", username);
        baseProperties.put("password", password);
        baseProperties.put("loginTimeout", 20);

        System.getenv().forEach((key, val) -> {
            if (key.startsWith("POSTGRES_OPT_")) {
                baseProperties.put(key.replace("POSTGRES_OPT_", ""), val);
            }
        });

        var base = copy();
        this.baseConnection = () -> DriverManager.getConnection(url, base);
    }

    @Override
    public IndexDatabase<?> getDatabase(String gameVersion, ModLoader loader) {
        var props = copy();
        props.setProperty("currentSchema", schema(gameVersion, loader));

        var db = new SQLDatabase(this, () -> DriverManager.getConnection(url, props), loader);

        var source = new PGSimpleDataSource();
        source.setUrl(url);
        baseProperties.forEach((k, v) -> {
            try {
                source.setProperty(k.toString(), v.toString());
            } catch (SQLException e) {
                Utils.sneakyThrow(e);
            }
        });
        source.setCurrentSchema(schema(gameVersion, loader));

        db.runFlyway(source);

        return db;
    }

    @Override
    public Jdbi setupReadOnlyConnection(String gameVersion, ModLoader loader) {
        var props = copy();
        props.put("readOnly", "true");
        props.put("currentSchema", schema(gameVersion, loader));
        return jdbi(props);
    }

    @Override
    public DatabaseSearchHelper search(String gameVersion, ModLoader loader, Consumer<Runnable> cancellationInvoker) {
        return new SQLSearchHelper(setupReadOnlyConnection(gameVersion, loader), gameVersion, loader, cancellationInvoker);
    }

    @Override
    public List<Version> getAllVersions() {
        try (var con = baseConnection.openConnection()) {
            var stmt = con.prepareStatement("select nspname from pg_catalog.pg_namespace");
            stmt.execute();

            var versions = new ArrayList<Version>();
            var rs = stmt.getResultSet();
            while (rs.next()) {
                var version = rs.getString(1);
                var spl = version.split("-");
                if (spl.length == 2 && ModLoader.LOADERS.contains(spl[1].toUpperCase(Locale.ROOT))) {
                    versions.add(new Version(spl[0], ModLoader.valueOf(spl[1].toUpperCase(Locale.ROOT))));
                }
            }

            return versions;
        } catch (Exception ex) {
            return List.of();
        }
    }

    @Override
    public boolean exists(String gameVersion, ModLoader loader) {
        try (var con = baseConnection.openConnection()) {
            var stmt = con.prepareStatement("select nspname from pg_catalog.pg_namespace where nspname = ?");
            stmt.setString(1, schema(gameVersion, loader));
            stmt.execute();
            return stmt.getResultSet().next();
        } catch (Exception ex) {
            return false;
        }
    }

    private Properties copy() {
        return new Properties(baseProperties);
    }

    private Jdbi jdbi(Properties props) {
        var jdbi = getJdbi(() -> DriverManager.getConnection(url, props));
        if (Boolean.parseBoolean(System.getenv().getOrDefault("LOG_SQL", "false"))) {
            jdbi.setSqlLogger(new SqlLogger() {
                @Override
                public void logBeforeExecution(StatementContext context) {
                    LOGGER.info("Executing query:\n{}", context.getStatement().toString());
                }
            });
        }
        return jdbi;
    }

    Jdbi getJdbi(ConnectionFactory factory) {
        var jdbi = Jdbi.create(factory);
        jdbi.installPlugin(new SqlObjectPlugin());
        jdbi.installPlugin(new PostgresPlugin());
        return jdbi;
    }

    private String schema(String version, ModLoader loader) {
        return version + "-" + loader.name().toLowerCase(Locale.ROOT);
    }
}
