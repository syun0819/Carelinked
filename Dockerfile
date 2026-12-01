FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY case-management/Carelinked.Cases.csproj case-management/
RUN dotnet restore case-management/Carelinked.Cases.csproj -p:IncludeLocalCatalog=false
COPY case-management/*.cs case-management/
COPY case-management/Migrations/ case-management/Migrations/
RUN dotnet publish case-management/Carelinked.Cases.csproj --configuration Release --no-restore -p:IncludeLocalCatalog=false --output /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
ENV CaseManagement__Mode=Online
EXPOSE 10000
COPY --from=build /app/ .
USER app
ENTRYPOINT ["dotnet", "Carelinked.Cases.dll"]
