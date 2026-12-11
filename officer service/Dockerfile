FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["OfficerService.csproj", "./"]
RUN dotnet restore "OfficerService.csproj"
COPY . .
RUN dotnet publish "OfficerService.csproj" --configuration Release --no-restore --output /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_ENVIRONMENT=Production
ENV Kestrel__Endpoints__Http__Url=http://0.0.0.0:5003
EXPOSE 5003
ENTRYPOINT ["dotnet", "OfficerService.dll"]
