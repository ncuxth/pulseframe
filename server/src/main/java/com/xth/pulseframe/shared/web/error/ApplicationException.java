package com.xth.pulseframe.shared.web.error;

import org.springframework.http.HttpStatus;

public final class ApplicationException extends RuntimeException {

    private final HttpStatus status;
    private final String title;
    private final String code;

    public ApplicationException(HttpStatus status, String title, String detail, String code) {
        super(detail);
        this.status = status;
        this.title = title;
        this.code = code;
    }

    HttpStatus status() {
        return status;
    }

    String title() {
        return title;
    }

    String code() {
        return code;
    }
}
