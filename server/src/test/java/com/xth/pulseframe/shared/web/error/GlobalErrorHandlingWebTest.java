package com.xth.pulseframe.shared.web.error;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.jayway.jsonpath.JsonPath;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ErrorScenarioController.class)
@Import({GlobalExceptionHandler.class, TraceIdFilter.class})
class GlobalErrorHandlingWebTest {

    private static final String TRACE_ID = "trace-test-123";

    @Autowired
    private MockMvc mockMvc;

    private final Logger errorLogger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final ListAppender<ILoggingEvent> logAppender = new ListAppender<>();

    @BeforeEach
    void captureErrorLogs() {
        logAppender.start();
        errorLogger.addAppender(logAppender);
    }

    @AfterEach
    void stopCapturingErrorLogs() {
        errorLogger.detachAppender(logAppender);
        logAppender.stop();
        logAppender.list.clear();
    }

    @Test
    void unexpectedErrorsReturnGenericProblemDetailsWithTheRequestTraceId() throws Exception {
        mockMvc.perform(get("/test/errors/unexpected")
                        .header(TraceIdFilter.HEADER_NAME, TRACE_ID))
                .andExpect(status().isInternalServerError())
                .andExpect(header().string(TraceIdFilter.HEADER_NAME, TRACE_ID))
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.title").value("Internal server error"))
                .andExpect(jsonPath("$.detail").value("The server could not complete the request."))
                .andExpect(jsonPath("$.instance").value("/test/errors/unexpected"))
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.traceId").value(TRACE_ID))
                .andExpect(content().string(not(containsString("sensitive failure"))));

        assertThat(logAppender.list)
                .anySatisfy(event -> {
                    assertThat(event.getMDCPropertyMap()).containsEntry("traceId", TRACE_ID);
                    assertThat(event.getThrowableProxy()).isNotNull();
                    assertThat(event.getThrowableProxy().getClassName())
                            .isEqualTo(IllegalStateException.class.getName());
                });
    }

    @Test
    void expectedApplicationErrorsReturnTheirStableCodeWithAGeneratedTraceId() throws Exception {
        MvcResult result = mockMvc.perform(get("/test/errors/expected"))
                .andExpect(status().isConflict())
                .andExpect(header().exists(TraceIdFilter.HEADER_NAME))
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.title").value("Request conflict"))
                .andExpect(jsonPath("$.detail").value("The request conflicts with the current state."))
                .andExpect(jsonPath("$.instance").value("/test/errors/expected"))
                .andExpect(jsonPath("$.code").value("DEMO_CONFLICT"))
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        String headerTraceId = result.getResponse().getHeader(TraceIdFilter.HEADER_NAME);

        assertThat(headerTraceId).isNotBlank();
        assertThat(JsonPath.<String>read(responseBody, "$.traceId")).isEqualTo(headerTraceId);
    }

    @Test
    void malformedRequestBodiesReturnAStableProblemCode() throws Exception {
        mockMvc.perform(post("/test/errors/payload")
                        .contentType(APPLICATION_JSON)
                        .content("{not-json"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.title").value("Invalid request"))
                .andExpect(jsonPath("$.detail").value("The request body is malformed."))
                .andExpect(jsonPath("$.instance").value("/test/errors/payload"))
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());
    }

    @Test
    void invalidRequestFieldsReturnAValidationProblem() throws Exception {
        mockMvc.perform(post("/test/errors/payload")
                        .contentType(APPLICATION_JSON)
                        .content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.title").value("Validation failed"))
                .andExpect(jsonPath("$.detail").value("One or more request fields are invalid."))
                .andExpect(jsonPath("$.instance").value("/test/errors/payload"))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());
    }

}

@RestController
@RequestMapping("/test/errors")
class ErrorScenarioController {

    @GetMapping("/unexpected")
    void unexpected() {
        throw new IllegalStateException("sensitive failure");
    }

    @GetMapping("/expected")
    void expected() {
        throw new ApplicationException(
                HttpStatus.CONFLICT,
                "Request conflict",
                "The request conflicts with the current state.",
                "DEMO_CONFLICT"
        );
    }

    @PostMapping("/payload")
    void payload(@Valid @RequestBody TestPayload payload) {
    }

    record TestPayload(@NotBlank String name) {
    }
}
