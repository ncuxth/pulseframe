package com.xth.pulseframe.system;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system")
class SystemStatusController {

    private static final Logger logger = LoggerFactory.getLogger(SystemStatusController.class);

    private final JdbcTemplate jdbcTemplate;

    SystemStatusController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/status")
    ResponseEntity<SystemStatusResponse> status() {
        try {
            jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return ResponseEntity.ok(SystemStatusResponse.available());
        } catch (DataAccessException exception) {
            logger.warn("Database status check failed");
            return ResponseEntity.ok(SystemStatusResponse.degraded());
        }
    }
}

record SystemStatusResponse(String status, String application, String database) {

    static SystemStatusResponse available() {
        return new SystemStatusResponse("UP", "UP", "UP");
    }

    static SystemStatusResponse degraded() {
        return new SystemStatusResponse("DEGRADED", "UP", "DOWN");
    }
}
