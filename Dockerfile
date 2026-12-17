FROM node:22-alpine AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM maven:3.9-amazoncorretto-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src src
COPY --from=ui /ui/dist src/main/resources/static
RUN mvn -B package

FROM amazoncorretto:21
WORKDIR /app
COPY --from=build /build/target/warmgrid-*.jar app.jar
RUN mkdir /data && chown 10001 /data
ENV WARMGRID_FILE=/data/plan.json
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar","--server.address=0.0.0.0"]
